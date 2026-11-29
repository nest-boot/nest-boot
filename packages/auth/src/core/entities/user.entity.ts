import { type Opt, t } from "@mikro-orm/core";
import { Entity, Index, Property, Unique } from "@mikro-orm/decorators/legacy";
import { BaseEntity, SearchableProperty } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { UserPermission } from "../enums/user-permission.enum.js";
import { UserRole } from "../enums/user-role.enum.js";

/** Built-in User entity with authentication persistence and access policies. */
@ObjectType()
@Entity({
  policies: [
    {
      command: "select",
      // Services enforce profile visibility, including custom Ability rules.
      using: "true",
      roles: ["authenticated"],
    },
    {
      command: "update",
      roles: ["authenticated"],
      using: "true",
      check: "true",
    },
    {
      command: "delete",
      roles: ["authenticated"],
      using: "true",
    },
  ],
})
@Index({ properties: ["createdAt"] })
export class User extends BaseEntity {
  /** Primary key (UUID v7, auto-generated). */
  @Field(() => ID)
  declare id: Opt<string>;

  /** Display name of the user. */
  @Property({ type: t.string })
  @Field(() => String)
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Unique email address of the user. */
  @Property({ type: t.string })
  @Unique()
  @Field(() => String)
  email!: string;

  /** Whether the email address has been verified. */
  @Property({
    type: t.boolean,
  })
  @Field(() => Boolean)
  emailVerified!: boolean;

  /** URL of the user's avatar image. */
  @Property({
    type: t.string,
    nullable: true,
  })
  @Field(() => String, { nullable: true })
  image?: Opt<string>;

  /** Application roles used to resolve user-administration permissions. */
  @Property({ type: t.array })
  @Field(() => [UserRole])
  roles: Opt<string[]> = ["user"];

  /** User-administration and session permissions granted to this identity. */
  @Property({ type: t.array })
  @Field(() => [UserPermission])
  permissions: Opt<string[]> = [];

  /** Whether the user is currently banned from authenticating. */
  @Property({
    type: t.boolean,
  })
  @Field(() => Boolean)
  banned: Opt<boolean> = false;

  /** Administrative reason for the current ban. */
  @Property({
    type: t.string,
    nullable: true,
  })
  @Field(() => String, { nullable: true })
  banReason?: Opt<string> | null = null;

  /** Time when the current ban expires; `null` means it is permanent. */
  @Property({ type: t.datetime, nullable: true })
  @Field(() => Date, { nullable: true })
  banExpiresAt?: Opt<Date> | null = null;

  /** Timestamp when the user was created. */
  @Field(() => Date)
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
