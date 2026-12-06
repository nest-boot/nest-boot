import { t } from "@mikro-orm/core";

import { EncryptedProperty, type EncryptedPropertyOptions } from "../index.js";

interface SecretEntity {
  secret: string;
}

export class InferredSecretEntity {
  @EncryptedProperty({ context: "entity:secret", nullable: true, lazy: true })
  secret!: string | null;
}

export const validOptions: EncryptedPropertyOptions<SecretEntity> = {
  context: "entity:secret",
  nullable: true,
  lazy: true,
};

export const forbiddenType: EncryptedPropertyOptions<SecretEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  type: t.string,
};

export const forbiddenColumnType: EncryptedPropertyOptions<SecretEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  columnType: "varchar(255)",
};

export const forbiddenColumnTypes: EncryptedPropertyOptions<SecretEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  columnTypes: ["varchar(255)"],
};

export const forbiddenLength: EncryptedPropertyOptions<SecretEntity> = {
  // @ts-expect-error EncryptedProperty fixes its storage type to text.
  length: 255,
};

export const forbiddenDefaultRaw: EncryptedPropertyOptions<SecretEntity> = {
  // @ts-expect-error EncryptedProperty forbids raw SQL defaults.
  defaultRaw: "'plaintext'",
};

export const forbiddenConcurrencyCheck: EncryptedPropertyOptions<SecretEntity> =
  {
    // @ts-expect-error EncryptedProperty forbids optimistic concurrency checks.
    concurrencyCheck: true,
  };
