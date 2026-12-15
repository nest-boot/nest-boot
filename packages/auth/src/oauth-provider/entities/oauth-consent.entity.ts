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
import { OAuthClient } from "./oauth-client.entity.js";

/** Private Better Auth storage for the oauthConsent model. */
@Entity({ policies: oauthPolicies() })
@Unique({ properties: ["user", "client", "referenceId"] })
export class OAuthConsent extends BaseEntity {
  @Index()
  @ManyToOne(() => OAuthClient, {
    ref: true,
    fieldName: "client_id",
    targetKey: "clientId",
    deleteRule: "cascade",
  })
  client!: Ref<OAuthClient>;

  @Index()
  @ManyToOne(() => User, { ref: true, nullable: true, deleteRule: "cascade" })
  user?: Ref<User> | null;

  @Index()
  @Property({ type: t.text, nullable: true })
  referenceId?: string | null;

  @Property({ type: t.array, nullable: true })
  resources?: string[] | null;

  @Property({ type: t.array, nullable: true })
  requestedUserInfoClaims?: string[] | null;

  @Property({ type: t.array })
  scopes!: string[];
}
