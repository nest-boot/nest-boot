import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { oauthPolicies } from "../utils/oauth-policies.util.js";

/** Private Better Auth storage for the oauthClientAssertion model. */
@Entity({ policies: oauthPolicies() })
export class OAuthClientAssertion extends BaseEntity {
  @Property({ type: t.datetime, length: 3 })
  expiresAt!: Date;

  /** The provider supplies a non-UUID assertion digest as its logical identifier. */
  @Property({ type: t.text, unique: true })
  digest!: string;
}
