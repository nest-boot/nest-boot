import type { PropertyOptions } from "@mikro-orm/core";

/**
 * Configuration options for the `@EncryptedProperty()` decorator.
 * Storage column type is fixed to `text`; `type`, `columnType`, `columnTypes`, `length`, `defaultRaw`, and `concurrencyCheck` cannot be customized.
 * @template T - Entity type owning the decorated property
 */
export interface EncryptedPropertyOptions<
  T extends object = object,
> extends Omit<
  PropertyOptions<T>,
  | "type"
  | "columnType"
  | "columnTypes"
  | "length"
  | "defaultRaw"
  | "concurrencyCheck"
> {
  /**
   * Optional HKDF domain-separation context passed to `CryptService`.
   * When omitted, values are encrypted and decrypted using the root `CryptService` key.
   */
  context?: string;
}
