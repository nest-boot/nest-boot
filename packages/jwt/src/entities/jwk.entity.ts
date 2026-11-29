import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import type { JWK } from "jose";

import type { JwtAlgorithm } from "../types/jwt-algorithm.type.js";

@Entity()
export class Jwk extends BaseEntity {
  /** Public JWK including its JWS `alg` parameter. */
  @Property({ type: t.json })
  publicKey!: JWK & { alg: JwtAlgorithm };

  /** Encrypted private key material. */
  @Property({ type: t.text, hidden: true })
  privateKey!: string;

  /** When this key stops signing new tokens. */
  @Property({ type: t.datetime })
  expiresAt!: Date;
}
