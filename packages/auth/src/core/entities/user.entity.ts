import { type Opt, t } from "@mikro-orm/core";
import { Entity, Index, Property, Unique } from "@mikro-orm/decorators/legacy";
import { BaseEntity, SearchableProperty } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import {
  DEFAULT_LANGUAGE,
  DEFAULT_TIMEZONE,
} from "../../common/schemas/regional-preferences.schema.js";
import { UserPermission } from "../enums/user-permission.enum.js";
import { UserRole } from "../enums/user-role.enum.js";

/** Built-in User entity with authentication persistence and access policies. */
@ObjectType({
  description:
    "An authenticated person or application user account on the platform.",
})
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
  @Field(() => ID, {
    description: "The user's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  /** Display name of the user. */
  @Property({ type: t.string })
  @Field(() => String, {
    description: "The user's display name.",
  })
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Unique email address of the user. */
  @Property({ type: t.string })
  @Unique()
  @Field(() => String, {
    description: "The user's unique primary email address.",
  })
  email!: string;

  /** Whether the email address has been verified. */
  @Property({
    type: t.boolean,
  })
  @Field(() => Boolean, {
    description: "Whether the user's email address has been verified.",
  })
  emailVerified!: boolean;

  /** URL of the user's avatar image. */
  @Property({
    type: t.string,
    nullable: true,
  })
  @Field(() => String, {
    nullable: true,
    description: "URL of the user's avatar image, or null if unset.",
  })
  image?: string;

  /** Time zone preferred by the user. */
  @Property({ type: t.text, default: DEFAULT_TIMEZONE })
  @Field(() => String, {
    description: "The user's preferred IANA time zone. Defaults to UTC.",
  })
  timezone: Opt<string> = DEFAULT_TIMEZONE;

  /** Language preferred by the user. */
  @Property({ type: t.text, default: DEFAULT_LANGUAGE })
  @Field(() => String, {
    description:
      "The user's preferred ISO 639-1 language code. Defaults to en.",
  })
  language: Opt<string> = DEFAULT_LANGUAGE;

  /** Application roles used to resolve user-administration permissions. */
  @Property({ type: t.array })
  @Field(() => [UserRole], {
    description: "Platform roles assigned to this user account.",
  })
  roles: Opt<string[]> = ["user"];

  /** User-administration and session permissions granted to this identity. */
  @Property({ type: t.array })
  @Field(() => [UserPermission], {
    description:
      "Explicit platform permission grants stored on this user account.",
  })
  permissions: Opt<string[]> = [];

  /** Whether the user is currently banned from authenticating. */
  @Property({
    type: t.boolean,
  })
  @Field(() => Boolean, {
    description:
      "Whether the user account is currently banned from signing in.",
  })
  banned: Opt<boolean> = false;

  /** Administrative reason for the current ban. */
  @Property({
    type: t.string,
    nullable: true,
  })
  @Field(() => String, {
    nullable: true,
    description:
      "Administrative reason recorded for the active ban, or null when not banned or no reason was provided.",
  })
  banReason?: string | null = null;

  /** Time when the current ban expires; `null` means it is permanent. */
  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the current ban automatically expires, in UTC. Null if the user is not banned or if the ban is permanent.",
  })
  banExpiresAt?: Date | null = null;

  /** Timestamp when the user was created. */
  @Field(() => Date, {
    description: "When the user account was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date, {
    description: "When the user account was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
