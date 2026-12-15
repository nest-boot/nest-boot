import { t } from "@mikro-orm/core";
import { Entity, Property, Unique } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { oauthPolicies } from "../utils/oauth-policies.util.js";

/** Private Better Auth storage for the oauthResource model. */
@Entity({ policies: oauthPolicies() })
export class OAuthResource extends BaseEntity {
  @Unique()
  @Property({ type: t.text })
  identifier!: string;

  @Property({ type: t.text })
  name!: string;

  @Property({ type: t.integer, nullable: true })
  accessTokenTtl?: number | null;

  @Property({ type: t.integer, nullable: true })
  refreshTokenTtl?: number | null;

  @Property({ type: t.text, nullable: true })
  signingAlgorithm?: string | null;

  @Property({ type: t.text, nullable: true })
  signingKeyId?: string | null;

  @Property({ type: t.array, nullable: true })
  allowedScopes?: string[] | null;

  @Property({ type: t.json, nullable: true })
  customClaims?: Record<string, unknown> | null;

  @Property({ type: t.boolean, nullable: true })
  dpopBoundAccessTokensRequired?: boolean | null;

  @Property({ type: t.boolean, nullable: true })
  disabled?: boolean | null;

  @Property({ type: t.integer, nullable: true })
  policyVersion?: number | null;

  @Property({ type: t.json, nullable: true })
  metadata?: Record<string, unknown> | null;
}
