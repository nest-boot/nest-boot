import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import { EncryptedProperty } from "@nest-boot/database-crypt";
import type { JWK } from "jose";

import type { JwtAlgorithm } from "../types/jwt-algorithm.type.js";

@Entity()
export class Jwk extends BaseEntity {
  /** Public JWK including its JWS `alg` parameter. */
  @Property({ type: t.json })
  publicKey!: JWK & { alg: JwtAlgorithm };

  /** PKCS#8 private key material, transparently encrypted at rest. */
  @EncryptedProperty({ context: "jwt", lazy: true, hidden: true })
  privateKey!: string;

  /** When this key stops signing new tokens. */
  @Property({ type: t.datetime, length: 3 })
  expiresAt!: Date;
}
