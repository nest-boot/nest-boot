import { type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { oauthPolicies } from "../utils/oauth-policies.util.js";
import { OAuthClient } from "./oauth-client.entity.js";
import { OAuthRefreshToken } from "./oauth-refresh-token.entity.js";

/** Private Better Auth storage for the oauthAccessToken model. */
@Entity({ policies: oauthPolicies() })
export class OAuthAccessToken extends BaseEntity {
  @Unique()
  @Property({ type: t.text })
  token!: string;

  @Index()
  @ManyToOne(() => OAuthClient, {
    ref: true,
    fieldName: "client_id",
    targetKey: "clientId",
    deleteRule: "cascade",
  })
  client!: Ref<OAuthClient>;

  @Index()
  @ManyToOne(() => Session, {
    ref: true,
    nullable: true,
    deleteRule: "set null",
  })
  session?: Ref<Session> | null;

  @Index()
  @ManyToOne(() => User, { ref: true, nullable: true, deleteRule: "cascade" })
  user?: Ref<User> | null;

  @Index()
  @Property({ type: t.text, nullable: true })
  referenceId?: string | null;

  @Index()
  @Property({ type: t.text, nullable: true })
  authorizationCodeId?: string | null;

  @Property({ type: t.array, nullable: true })
  resources?: string[] | null;

  @Property({ type: t.array, nullable: true })
  requestedUserInfoClaims?: string[] | null;

  @Index()
  @ManyToOne(() => OAuthRefreshToken, {
    ref: true,
    fieldName: "refresh_id",
    nullable: true,
    deleteRule: "cascade",
  })
  refreshToken?: Ref<OAuthRefreshToken> | null;

  @Property({ type: t.datetime, length: 3 })
  expiresAt!: Date;

  @Property({ type: t.datetime, length: 3, nullable: true })
  revoked?: Date | null;

  @Property({ type: t.json, nullable: true })
  confirmation?: Record<string, unknown> | null;

  @Property({ type: t.array })
  scopes!: string[];
}
