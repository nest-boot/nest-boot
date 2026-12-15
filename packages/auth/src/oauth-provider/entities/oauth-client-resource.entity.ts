import { type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

import { oauthPolicies } from "../utils/oauth-policies.util.js";
import { OAuthClient } from "./oauth-client.entity.js";
import { OAuthResource } from "./oauth-resource.entity.js";

/** Private Better Auth storage for the oauthClientResource model. */
@Entity({ policies: oauthPolicies() })
@Unique({ properties: ["client", "resource"] })
export class OAuthClientResource extends BaseEntity {
  @Index()
  @ManyToOne(() => OAuthClient, {
    ref: true,
    fieldName: "client_id",
    targetKey: "clientId",
    deleteRule: "cascade",
  })
  client!: Ref<OAuthClient>;

  @Index()
  @ManyToOne(() => OAuthResource, {
    ref: true,
    fieldName: "resource_id",
    targetKey: "identifier",
    deleteRule: "cascade",
  })
  resource!: Ref<OAuthResource>;

  @Property({ type: t.json, nullable: true })
  metadata?: Record<string, unknown> | null;
}
