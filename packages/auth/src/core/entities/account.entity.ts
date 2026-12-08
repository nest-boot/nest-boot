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

import { User } from "./user.entity.js";

/** Built-in Account entity with authentication persistence and access policies. */
@Entity({
  policies: [
    {
      command: "select",
      roles: ["authenticated"],
      using: ({ user }) =>
        `"${user}" = nullif(current_setting('app.auth.user.id', true), '')::uuid`,
    },
  ],
})
@ObjectType({
  description:
    "An authentication credential or external identity provider account linked to a user.",
})
@Unique({ properties: ["issuer", "accountId"] })
export class Account extends BaseEntity {
  /** Primary key (UUID v7, auto-generated). */
  @Field(() => ID, {
    description: "The linked account record's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  /** Provider-scoped account identifier. */
  @Property({ type: t.text })
  @Field(() => ID, {
    description:
      "Subject or account identifier issued by the authentication provider.",
  })
  accountId!: string;

  /** Stable issuer namespace used together with {@link accountId}. */
  @Property({ type: t.text })
  @Field(() => String, {
    description:
      "Stable issuer URI or namespace disambiguating `accountId` across providers.",
  })
  issuer!: string;

  /** Authentication provider identifier (e.g. `"google"`, `"credential"`). */
  @Property({ type: t.text })
  @Field(() => ID, {
    description:
      "Identifier of the configured authentication provider (such as `credential` or `google`).",
  })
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
  accessToken?: string;

  /** OAuth refresh token, if available. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  refreshToken?: string;

  /** OpenID Connect ID token, if available. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  idToken?: string;

  /** Expiration timestamp of the access token. */
  @Property({ type: t.datetime, nullable: true })
  @HideField()
  accessTokenExpiresAt?: Date;

  /** Expiration timestamp of the refresh token. */
  @Property({ type: t.datetime, nullable: true })
  @HideField()
  refreshTokenExpiresAt?: Date;

  /** OAuth scopes granted to this account. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  scope?: string;

  /** Hashed password for credential-based accounts. */
  @Property({ type: t.text, nullable: true })
  @HideField()
  password?: string;

  /** Timestamp when the account was created. */
  @Field(() => Date, {
    description: "When the linked account was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date, {
    description: "When the linked account was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;

  /**
   * Granted OAuth scopes; credentials are intentionally not GraphQL fields.
   * @returns Nonempty scopes parsed from the provider's scope string.
   */
  @Field(() => [String], {
    description:
      "OAuth or OpenID Connect scopes granted by the external provider.",
  })
  get scopes(): Opt<string[]> {
    return this.scope?.split(/[,\s]+/).filter(Boolean) ?? [];
  }
}
