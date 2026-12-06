import {
  type EntityProperty,
  type Platform,
  type TransformContext,
  Type,
} from "@mikro-orm/core";
import { type CryptOptions, CryptService } from "@nest-boot/crypt";

interface ServiceCacheState {
  service: CryptService;
  hydrated: Map<string, string>;
  prepared: Map<string, string>;
}

const DEFAULT_MAX_CACHE_ENTRIES = 2048;
const MAX_PREPARED_CACHE_ENTRIES = 256;
const MAX_CACHEABLE_JWE_LENGTH = 16_384;
const PLAINTEXT_CACHES = new WeakMap<EncryptedType, ServiceCacheState>();

/**
 * MikroORM custom property type that transparently encrypts string values into
 * Compact JWE tokens on write and decrypts them back to plaintext strings on read.
 *
 * Uses bounded per-`CryptService` LRU caches separating hydrated database ciphertexts
 * from transient `flush()` snapshot candidates so `compareValues` and `mergeData`
 * resolve in `O(1)` without redundant AES-GCM decryptions or cache pollution, while
 * keeping every `INSERT` / `UPDATE` non-deterministic with fresh random IVs and CEKs.
 */
export class EncryptedType extends Type<
  string | null | undefined,
  string | null | undefined
> {
  /** Optional HKDF domain-separation context passed to `CryptService`. */
  readonly context?: string;

  private readonly cryptOptions?: CryptOptions;
  private readonly maxCacheEntries: number;
  private readonly maxPreparedEntries: number;

  /**
   * Creates a new `EncryptedType` bound to an optional HKDF domain-separation context.
   * @param context - Non-empty HKDF context string, or `undefined` for the root key
   * @param maxCacheEntries - Maximum cached hydrated `jwe -> plaintext` entries per `CryptService` instance
   */
  constructor(context?: string, maxCacheEntries = DEFAULT_MAX_CACHE_ENTRIES) {
    super();
    if (
      context !== undefined &&
      (typeof context !== "string" || !context.trim())
    ) {
      throw new Error("EncryptedProperty context must be a non-empty string.");
    }
    this.context = context;
    this.cryptOptions = context !== undefined ? { context } : undefined;
    this.maxCacheEntries = maxCacheEntries;
    this.maxPreparedEntries = Math.min(
      maxCacheEntries,
      MAX_PREPARED_CACHE_ENTRIES,
    );
  }

  /**
   * Returns the bounded cache state scoped to a specific `CryptService` instance.
   * Scoping by `CryptService` via `WeakMap` guarantees instant invalidation and GC if `CryptService.init()` rotates keys.
   * @param service - Active `CryptService` instance
   * @returns Cache state for `service`
   */
  private getCacheState(service: CryptService): ServiceCacheState {
    let state = PLAINTEXT_CACHES.get(this);
    if (state?.service !== service) {
      state = {
        service,
        hydrated: new Map<string, string>(),
        prepared: new Map<string, string>(),
      };
      PLAINTEXT_CACHES.set(this, state);
    }
    return state;
  }

  /**
   * Inserts a `jwe -> plaintext` entry into a bounded `Map` using FIFO/LRU eviction.
   * @param map - Target bounded map
   * @param key - Compact JWE string
   * @param value - Verified UTF-8 plaintext string
   * @param maxEntries - Maximum capacity of `map`
   */
  private setBoundedLru(
    map: Map<string, string>,
    key: string,
    value: string,
    maxEntries: number,
  ): void {
    if (map.size >= maxEntries) {
      map.delete(String(map.keys().next().value));
    }
    map.set(key, value);
  }

  /**
   * Encrypts a plaintext JS string into a Compact JWE string before writing to the database.
   * @param value - Plaintext string or nullish value
   * @param _platform - Target database platform
   * @param transformContext - MikroORM conversion mode metadata
   * @returns Compact JWE string or nullish value
   */
  override convertToDatabaseValue(
    value: string | null | undefined,
    _platform: Platform,
    transformContext?: TransformContext,
  ): string | null | undefined {
    if (value == null) {
      return value;
    }
    if (typeof value !== "string") {
      throw new TypeError("Encrypted property value must be a string.");
    }
    if (transformContext?.mode === "discovery") {
      return value;
    }
    if (transformContext?.mode === "query") {
      throw new Error(
        "Encrypted properties cannot be queried by value; filter by null or non-encrypted columns instead.",
      );
    }

    const service = CryptService.instance;
    const jwe = service.encryptSync(value, this.cryptOptions);
    if (jwe.length <= MAX_CACHEABLE_JWE_LENGTH && this.maxPreparedEntries > 0) {
      this.setBoundedLru(
        this.getCacheState(service).prepared,
        jwe,
        value,
        this.maxPreparedEntries,
      );
    }
    return jwe;
  }

  /**
   * Decrypts a Compact JWE database value back into a plaintext JS string during hydration.
   * @param value - Compact JWE string or nullish value from the database
   * @returns Decrypted plaintext string or nullish value
   */
  override convertToJSValue(
    value: string | null | undefined,
  ): string | null | undefined {
    if (value == null) {
      return value;
    }
    if (typeof value !== "string") {
      throw new TypeError("Encrypted database value must be a string.");
    }

    const service = CryptService.instance;
    const state = this.getCacheState(service);
    const hydrated = state.hydrated.get(value);
    if (hydrated !== undefined) {
      state.hydrated.delete(value);
      state.hydrated.set(value, hydrated);
      return hydrated;
    }
    const prepared = state.prepared.get(value);
    if (prepared !== undefined) {
      return prepared;
    }

    const plaintext = service.decryptSync(value, this.cryptOptions);
    if (value.length <= MAX_CACHEABLE_JWE_LENGTH && this.maxCacheEntries > 0) {
      this.setBoundedLru(
        state.hydrated,
        value,
        plaintext,
        this.maxCacheEntries,
      );
    }
    return plaintext;
  }

  /**
   * Treats database representations as strings in MikroORM's comparator pipeline.
   * @returns `"string"`
   */
  override compareAsType(): string {
    return "string";
  }

  /**
   * Skips redundant re-encryption into `__originalEntityData` during row hydration.
   * @returns `false`
   */
  override ensureComparable(): boolean {
    return false;
  }

  /**
   * Compares two JWE database snapshots by their plaintexts (using the bounded LRU caches
   * to avoid AES-GCM decryptions during `em.flush()`) so randomized IVs never trigger
   * phantom `UPDATE` statements on unchanged entities.
   * @param a - Previous JWE snapshot value
   * @param b - Current JWE snapshot value
   * @returns `true` if both values represent the same plaintext
   */
  override compareValues(
    a: string | null | undefined,
    b: string | null | undefined,
  ): boolean {
    if (a === b) {
      return true;
    }
    if (a == null || b == null) {
      return false;
    }
    try {
      return this.convertToJSValue(a) === this.convertToJSValue(b);
    } catch {
      return false;
    }
  }

  /**
   * Fixes encrypted SQL columns to unbounded `TEXT`.
   * @param prop - Entity property metadata
   * @param platform - Target database platform
   * @returns SQL `TEXT` column type declaration
   */
  override getColumnType(prop: EntityProperty, platform: Platform): string {
    return platform.getTextTypeDeclarationSQL(prop);
  }
}
