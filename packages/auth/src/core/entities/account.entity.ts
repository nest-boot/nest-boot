import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { userScopePolicy } from "../../common/policies/user-scope.policy.js";
import { User } from "./user.entity.js";

/** Built-in Account entity with authentication persistence and access policies. */
@Entity({
  policies: [userScopePolicy({ property: "user", command: "select" })],
})
@ObjectType()
@Unique({ properties: ["issuer", "accountId"] })
export class Account extends BaseEntity {
  /** Primary key (UUID v7, auto-generated). */
  @Field(() => ID)
  declare id: Opt<string>;

  /** Provider-scoped account identifier. */
  @Property({ type: t.text })
  @Field(() => ID)
  accountId!: string;

  /** Stable issuer namespace used together with {@link accountId}. */
  @Property({ type: t.text })
  @Field(() => String)
  issuer!: string;

  /** Authentication provider identifier (e.g. `"google"`, `"credential"`). */
  @Property({ type: t.text })
  @Field(() => ID)
  providerId!: string;

  /** User that owns this record. */
  @Index()
  @ManyToOne(() => User, {
    fieldName: "user_id",
    ref: true,
    deleteRule: "cascade",
  })
  @HideField()
  user!: Ref<User>;

  /** OAuth access token, if available. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  accessToken?: Opt<string>;

  /** OAuth refresh token, if available. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  refreshToken?: Opt<string>;

  /** OpenID Connect ID token, if available. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  idToken?: Opt<string>;

  /** Expiration timestamp of the access token. */
  @Property({ type: t.datetime, nullable: true })
  @HideField()
  accessTokenExpiresAt?: Opt<Date>;

  /** Expiration timestamp of the refresh token. */
  @Property({ type: t.datetime, nullable: true })
  @HideField()
  refreshTokenExpiresAt?: Opt<Date>;

  /** OAuth scopes granted to this account. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  scope?: Opt<string>;

  /** Hashed password for credential-based accounts. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  password?: Opt<string>;

  /** Timestamp when the account was created. */
  @Field(() => Date)
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date)
  declare updatedAt: Opt<Date>;

  /**
   * Granted OAuth scopes; credentials are intentionally not GraphQL fields.
   * @returns Nonempty scopes parsed from the provider's scope string.
   */
  @Field(() => [String])
  get scopes(): Opt<string[]> {
    return this.scope?.split(/[,\s]+/).filter(Boolean) ?? [];
  }
}
