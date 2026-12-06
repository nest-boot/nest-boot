import {
  type EntityProperty,
  type Platform,
  type TransformContext,
  Type,
} from "@mikro-orm/core";
import { type CryptOptions, CryptService } from "@nest-boot/crypt";

/**
 * Stateless MikroORM custom property type that transparently encrypts string values into
 * Compact JWE tokens on write and decrypts them back to plaintext strings on read.
 *
 * Compares database snapshots by decrypted plaintext in `compareValues()` so randomized
 * IVs and CEKs never trigger phantom `UPDATE` statements on unchanged entities during
 * `em.flush()`, without retaining decrypted plaintexts in memory across operations.
 */
export class EncryptedType extends Type<
  string | null | undefined,
  string | null | undefined
> {
  /** Optional HKDF domain-separation context passed to `CryptService`. */
  readonly context?: string;

  private readonly cryptOptions?: CryptOptions;

  /**
   * Creates a new `EncryptedType` bound to an optional HKDF domain-separation context.
   * @param context - Non-empty HKDF context string, or `undefined` for the root key
   */
  constructor(context?: string) {
    super();
    if (
      context !== undefined &&
      (typeof context !== "string" || !context.trim())
    ) {
      throw new Error("EncryptedProperty context must be a non-empty string.");
    }
    this.context = context;
    this.cryptOptions = context !== undefined ? { context } : undefined;

    let currentProp: EntityProperty | undefined;
    Object.defineProperty(this, "prop", {
      configurable: true,
      enumerable: true,
      get: () => currentProp,
      set: (prop: EntityProperty | undefined) => {
        if (prop) {
          this.validateAndNormalizeProperty(prop);
        }
        currentProp = prop;
      },
    });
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
  ): string | null | undefined;
  override convertToDatabaseValue(
    value: boolean,
    _platform: Platform,
    transformContext: TransformContext & { fromQuery: true; key: "$exists" },
  ): boolean;
  override convertToDatabaseValue(
    value: string | boolean | null | undefined,
    _platform: Platform,
    transformContext?: TransformContext,
  ): string | boolean | null | undefined {
    if (
      transformContext?.fromQuery &&
      transformContext.key === "$exists" &&
      typeof value === "boolean"
    ) {
      return value;
    }
    if (value == null) {
      return value;
    }
    if (typeof value !== "string") {
      throw new TypeError("Encrypted property value must be a string.");
    }
    if (transformContext?.mode === "discovery") {
      throw new Error(
        "Encrypted properties cannot infer or emit plaintext database defaults.",
      );
    }
    if (transformContext?.mode === "query") {
      throw new Error(
        "Encrypted properties cannot be queried by value; filter by null or non-encrypted columns instead.",
      );
    }

    return CryptService.encryptSync(value, this.cryptOptions);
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

    return CryptService.decryptSync(value, this.cryptOptions);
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
   * Compares two JWE database snapshots by their decrypted plaintexts so randomized IVs
   * never trigger phantom `UPDATE` statements on unchanged entities during `em.flush()`.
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
   * Fixes encrypted SQL columns to unbounded `TEXT` and suppresses plaintext SQL `DEFAULT`
   * clauses by lifting any inferred or configured non-null JS default into `prop.onCreate`.
   * @param prop - Entity property metadata
   * @param platform - Target database platform
   * @returns SQL `TEXT` column type declaration
   */
  override getColumnType(prop: EntityProperty, platform: Platform): string {
    this.validateAndNormalizeProperty(prop);
    return platform.getTextTypeDeclarationSQL(prop);
  }

  private validateAndNormalizeProperty(prop: EntityProperty): void {
    if (prop.concurrencyCheck) {
      throw new Error(
        "Encrypted properties cannot be used as optimistic concurrency checks.",
      );
    }
    if (prop.defaultRaw !== undefined && prop.defaultRaw !== "null") {
      throw new Error(
        "Encrypted properties do not support non-null SQL defaultRaw values.",
      );
    }
    if (prop.default !== undefined && prop.default !== null) {
      const defaultValue = prop.default as unknown;
      if (typeof defaultValue !== "string") {
        throw new TypeError("Encrypted property value must be a string.");
      }
      const propName = prop.name;
      prop.onCreate ??= (entity: unknown) =>
        (entity as Record<string, unknown>)[propName] === null
          ? null
          : defaultValue;
      delete prop.default;
    }
  }
}
