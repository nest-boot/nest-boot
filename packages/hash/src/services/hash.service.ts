import {
  argon2,
  type Argon2Algorithm,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

import { ConfigService } from "@nest-boot/config";
import { Inject, Injectable, Optional } from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../hash.module-definition.js";
import type { HashModuleOptions } from "../interfaces/hash-module-options.interface.js";
import type { HashOptions } from "../interfaces/hash-options.interface.js";
import { deriveKey } from "../utils/derive-key.util.js";
import { estimateEntropy } from "../utils/estimate-entropy.util.js";

const argon2Async = promisify(argon2);
const encoder = new TextEncoder();

const DEFAULT_MEMORY_COST = 19_456;
const DEFAULT_TIME_COST = 2;
const DEFAULT_PARALLELISM = 1;
const SALT_LENGTH = 16;
const TAG_LENGTH = 32;

const MAX_PHC_LENGTH = 512;
const MAX_MEMORY_COST = 262_144;
const MAX_TIME_COST = 16;
const MAX_PARALLELISM = 16;
const MIN_SALT_LENGTH = 8;
const MAX_SALT_LENGTH = 64;
const MIN_TAG_LENGTH = 16;
const MAX_TAG_LENGTH = 64;

const PHC_PATTERN =
  /^\$(argon2(?:id|i|d))\$v=19\$m=([1-9]\d{0,6}),t=([1-9]\d{0,2}),p=([1-9]\d{0,2})\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

/**
 * Service that provides password hashing and verification using Node.js native Argon2id.
 *
 * Uses HKDF-SHA256 under the `"hash"` / `"hash:<context>"` `info` domain to derive a 32-byte
 * pepper on demand without retaining derived subkeys in memory.
 */
@Injectable()
export class HashService {
  /**
   * UTF-8 encoded secret key material used for HKDF pepper derivation.
   * @internal
   */
  private readonly secretBytes: Uint8Array;

  /**
   * Creates a new HashService instance.
   * @param options - Optional module options containing the secret key
   * @param configService - Optional Nest Boot ConfigService for resolving `HASH_SECRET` or `APP_SECRET`
   * @throws {Error} If the resolved secret is missing, shorter than 32 characters, or low-entropy
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options: HashModuleOptions = {},
    @Optional()
    configService?: ConfigService,
  ) {
    const secret =
      options.secret ??
      configService?.get<string>("HASH_SECRET") ??
      configService?.get<string>("APP_SECRET") ??
      process.env.HASH_SECRET ??
      process.env.APP_SECRET;

    if (!secret) {
      throw new Error(
        "Hash secret is required.\n" +
          "Set HASH_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
          "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
      );
    }

    if (secret.length < 32) {
      throw new Error(
        "Hash secret must be at least 32 characters long.\n" +
          "Set HASH_SECRET or APP_SECRET environment variable, or pass a secret option.\n" +
          "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
      );
    }

    if (estimateEntropy(secret) < 120) {
      throw new Error(
        "Hash secret appears low-entropy.\n" +
          "Use a randomly generated secret for production.\n" +
          "Generate a secure secret with:\n  node --input-type=module -e \"import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('base64url'))\"",
      );
    }

    this.secretBytes = encoder.encode(secret);
  }

  /**
   * Asynchronously hashes a value using Argon2id with an HKDF-SHA256 derived pepper.
   * @param value - The plaintext string or byte array to hash
   * @param options - Optional hashing settings including HKDF context
   * @returns An RFC 9106 Argon2id PHC string
   * @throws {Error} If `options.context` is an empty or whitespace-only string
   */
  async hash(
    value: string | Uint8Array,
    options?: HashOptions,
  ): Promise<string> {
    const secret = deriveKey(this.secretBytes, options?.context);
    const salt = randomBytes(SALT_LENGTH);
    const tag = await argon2Async("argon2id", {
      message: value,
      nonce: salt,
      parallelism: DEFAULT_PARALLELISM,
      tagLength: TAG_LENGTH,
      memory: DEFAULT_MEMORY_COST,
      passes: DEFAULT_TIME_COST,
      secret,
    });

    const saltB64 = salt.toString("base64").replace(/=+$/, "");
    const tagB64 = tag.toString("base64").replace(/=+$/, "");

    return `$argon2id$v=19$m=${String(DEFAULT_MEMORY_COST)},t=${String(DEFAULT_TIME_COST)},p=${String(DEFAULT_PARALLELISM)}$${saltB64}$${tagB64}`;
  }

  /**
   * Asynchronously verifies a value against an Argon2 PHC hash string using an HKDF-SHA256 derived pepper.
   * Malformed, unsupported, out-of-bounds, or mismatched hash strings safely resolve to `false`.
   * @param hashed - The stored Argon2 PHC string to verify against
   * @param value - The plaintext string or byte array to verify
   * @param options - Optional verification settings including HKDF context
   * @returns `true` if the value matches the hash under the derived pepper, `false` otherwise
   * @throws {Error} If `options.context` is an empty or whitespace-only string
   */
  async verify(
    hashed: string,
    value: string | Uint8Array,
    options?: HashOptions,
  ): Promise<boolean> {
    const secret = deriveKey(this.secretBytes, options?.context);

    if (typeof hashed !== "string" || hashed.length > MAX_PHC_LENGTH) {
      return false;
    }

    const match = PHC_PATTERN.exec(hashed);
    if (!match) {
      return false;
    }

    const [, algorithm, memoryStr, passesStr, parallelismStr, saltB64, tagB64] =
      match;
    const memory = Number(memoryStr);
    const passes = Number(passesStr);
    const parallelism = Number(parallelismStr);

    if (
      parallelism > MAX_PARALLELISM ||
      passes > MAX_TIME_COST ||
      memory < 8 * parallelism ||
      memory > MAX_MEMORY_COST
    ) {
      return false;
    }

    const salt = Buffer.from(saltB64, "base64");
    const expectedTag = Buffer.from(tagB64, "base64");

    if (
      salt.toString("base64").replace(/=+$/, "") !== saltB64 ||
      expectedTag.toString("base64").replace(/=+$/, "") !== tagB64 ||
      salt.byteLength < MIN_SALT_LENGTH ||
      salt.byteLength > MAX_SALT_LENGTH ||
      expectedTag.byteLength < MIN_TAG_LENGTH ||
      expectedTag.byteLength > MAX_TAG_LENGTH
    ) {
      return false;
    }

    const computedTag = await argon2Async(algorithm as Argon2Algorithm, {
      message: value,
      nonce: salt,
      parallelism,
      tagLength: expectedTag.byteLength,
      memory,
      passes,
      secret,
    });

    return timingSafeEqual(computedTag, expectedTag);
  }
}
