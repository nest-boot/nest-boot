import type { PropertyOptions } from "@mikro-orm/core";
import { Property } from "@mikro-orm/decorators/legacy";

import { EncryptedType } from "../encrypted-type.js";
import type { EncryptedPropertyOptions } from "../interfaces/encrypted-property-options.interface.js";

const FORBIDDEN_TYPE_OPTIONS = [
  "type",
  "columnType",
  "columnTypes",
  "length",
] as const;

/**
 * Decorator that marks an entity string property for transparent JWE encryption at rest.
 * Values remain plaintext in JavaScript memory, are encrypted into Compact JWE strings
 * in a fixed `TEXT` column when persisted, and are automatically decrypted when read.
 * @template T - Entity type owning the decorated property
 * @param options - MikroORM property options (excluding storage type options, `defaultRaw`, and `concurrencyCheck`) and optional HKDF context
 * @returns Property decorator configuring `EncryptedType`
 * @throws {Error} If context is empty, a forbidden storage type, `defaultRaw`, or `concurrencyCheck` option is supplied, or the target is a symbol property
 * @example
 * ```typescript
 * import { Entity } from '@mikro-orm/decorators/legacy';
 * import { EncryptedProperty } from '@nest-boot/database-crypt';
 *
 * @Entity()
 * export class User {
 *   @EncryptedProperty({ context: 'user:ssn' })
 *   ssn!: string;
 * }
 * ```
 */
export function EncryptedProperty<T extends object>(
  options?: EncryptedPropertyOptions<T>,
): (target: T, propertyKey: string | symbol) => void {
  if (options) {
    const rawOptions = options as Record<string, unknown>;
    for (const key of FORBIDDEN_TYPE_OPTIONS) {
      if (rawOptions[key] !== undefined) {
        throw new Error(
          "EncryptedProperty fixes its storage type to text and does not accept type, columnType, columnTypes, or length.",
        );
      }
    }
    if (rawOptions.defaultRaw !== undefined) {
      throw new Error("EncryptedProperty does not accept defaultRaw.");
    }
    if (rawOptions.concurrencyCheck !== undefined) {
      throw new Error("EncryptedProperty does not accept concurrencyCheck.");
    }
  }

  const { context, ...propertyOptions } = options ?? {};
  const encryptedType = new EncryptedType(context);

  return function (target: T, propertyKey: string | symbol) {
    if (typeof propertyKey !== "string") {
      throw new Error(
        "EncryptedProperty decorator can only be used on string properties.",
      );
    }

    Property({
      ...(propertyOptions as PropertyOptions<T>),
      type: encryptedType,
    })(target, propertyKey);
  };
}
