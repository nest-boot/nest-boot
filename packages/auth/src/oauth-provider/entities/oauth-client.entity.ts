import { type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { User } from "../../core/entities/user.entity.js";
import { oauthPolicies } from "../utils/oauth-policies.util.js";

/** Private Better Auth storage for the oauthClient model. */
@Entity({ policies: oauthPolicies() })
export class OAuthClient extends BaseEntity {
  @Unique()
  @Property({ type: t.text })
  clientId!: string;

  @Property({ type: t.text, nullable: true })
  clientSecret?: string | null;

  @Property({ type: t.text, nullable: true })
  clientDiscoveryId?: string | null;

  @Property({ type: t.boolean, nullable: true })
  disabled?: boolean | null;

  @Property({ type: t.boolean, nullable: true })
  skipConsent?: boolean | null;

  @Property({ type: t.boolean, nullable: true })
  enableEndSession?: boolean | null;

  @Property({ type: t.text, nullable: true })
  subjectType?: string | null;

  @Property({ type: t.array, nullable: true })
  scopes?: string[] | null;

  @Property({ type: t.array, nullable: true })
  clientCredentialsScopes?: string[] | null;

  @Index()
  @ManyToOne(() => User, { ref: true, nullable: true, deleteRule: "cascade" })
  user?: Ref<User> | null;

  @Property({ type: t.text, nullable: true })
  name?: string | null;

  @Property({ type: t.text, nullable: true })
  uri?: string | null;

  @Property({ type: t.text, nullable: true })
  icon?: string | null;

  @Property({ type: t.array, nullable: true })
  contacts?: string[] | null;

  @Property({ type: t.text, nullable: true })
  tos?: string | null;

  @Property({ type: t.text, nullable: true })
  policy?: string | null;

  @Property({ type: t.text, nullable: true })
  softwareId?: string | null;

  @Property({ type: t.text, nullable: true })
  softwareVersion?: string | null;

  @Property({ type: t.text, nullable: true })
  softwareStatement?: string | null;

  @Property({ type: t.array })
  redirectUris!: string[];

  @Property({ type: t.array, nullable: true })
  postLogoutRedirectUris?: string[] | null;

  @Property({ type: t.text, nullable: true })
  backchannelLogoutUri?: string | null;

  @Property({ type: t.boolean, nullable: true })
  backchannelLogoutSessionRequired?: boolean | null;

  @Property({ type: t.text, nullable: true })
  tokenEndpointAuthMethod?: string | null;

  @Property({ type: t.text, nullable: true })
  applicationType?: string | null;

  @Property({ type: t.text, nullable: true })
  jwks?: string | null;

  @Property({ type: t.text, nullable: true })
  jwksUri?: string | null;

  @Property({ type: t.array, nullable: true })
  grantTypes?: string[] | null;

  @Property({ type: t.array, nullable: true })
  responseTypes?: string[] | null;

  @Property({ type: t.boolean, nullable: true })
  requirePKCE?: boolean | null;

  @Property({ type: t.boolean, nullable: true })
  dpopBoundAccessTokens?: boolean | null;

  @Index()
  @Property({ type: t.text, nullable: true })
  referenceId?: string | null;

  @Property({ type: t.json, nullable: true })
  metadata?: Record<string, unknown> | null;
}
