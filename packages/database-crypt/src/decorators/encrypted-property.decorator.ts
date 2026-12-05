import type { PropertyOptions } from "@mikro-orm/core";
import { Property } from "@mikro-orm/decorators/legacy";

import { EncryptedType } from "../encrypted-type.js";
import type { EncryptedPropertyOptions } from "../interfaces/encrypted-property-options.interface.js";

interface OwnEncryptedState {
  context?: string;
  options: Record<string, unknown>;
}

const OWN_ENCRYPTED_STATES = new WeakMap<
  object,
  Map<string, OwnEncryptedState>
>();

/**
 * Decorator that marks an entity string property for transparent JWE encryption at rest.
 * Values remain plaintext in JavaScript memory, are encrypted into Compact JWE strings
 * when persisted, and are automatically decrypted when the lazy property is populated.
 * @template T - Entity type owning the decorated property
 * @param options - MikroORM property options and optional HKDF context
 * @returns Property decorator configuring `EncryptedType` with `hidden: true` and `lazy: true` defaults
 * @throws {Error} If context is an empty string or the decorated target is a symbol property
 * @example
 * ```typescript
 * import { t } from '@mikro-orm/core';
 * import { Entity } from '@mikro-orm/decorators/legacy';
 * import { EncryptedProperty } from '@nest-boot/database-crypt';
 *
 * @Entity()
 * export class User {
 *   @EncryptedProperty({ type: t.string, context: 'user:ssn' })
 *   ssn!: string;
 * }
 * ```
 */
export function EncryptedProperty<T extends object>(
  options?: EncryptedPropertyOptions<T>,
): PropertyDecorator {
  const { context, ...propertyOptions } = options ?? {};
  if (
    context !== undefined &&
    (typeof context !== "string" || !context.trim())
  ) {
    throw new Error("EncryptedProperty context must be a non-empty string.");
  }

  return function (target: object, propertyKey: string | symbol) {
    if (typeof propertyKey !== "string") {
      throw new Error(
        "EncryptedProperty decorator can only be used on string properties.",
      );
    }

    let ownStates = OWN_ENCRYPTED_STATES.get(target);
    if (!ownStates) {
      ownStates = new Map<string, OwnEncryptedState>();
      OWN_ENCRYPTED_STATES.set(target, ownStates);
    }

    const previousState = ownStates.get(propertyKey);
    const effectiveContext = previousState
      ? (context ?? previousState.context)
      : context;
    const mergedOptions: Record<string, unknown> = {
      ...(previousState ? previousState.options : { hidden: true, lazy: true }),
      ...(propertyOptions as Record<string, unknown>),
    };

    const persistedOptions = { ...mergedOptions };
    delete persistedOptions.check;
    ownStates.set(propertyKey, {
      context: effectiveContext,
      options: persistedOptions,
    });

    const encryptedType = new EncryptedType(effectiveContext);

    Property({
      ...(mergedOptions as PropertyOptions<T>),
      type: encryptedType,
    })(target as T, propertyKey);
  };
}
