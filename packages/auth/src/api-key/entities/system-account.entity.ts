import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Index,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity, SearchableProperty } from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { SystemAccountPermission } from "../../admin/enums/system-account-permission.enum.js";
import { User } from "../../core/entities/user.entity.js";

/** Platform identity owned independently of the administrator that created it. */
@ObjectType({
  isAbstract: true,
  description:
    "A non-interactive platform system identity used for cross-tenant integrations and automation via `SystemApiKey` credentials.",
})
@Entity({
  tableName: "system_account",
  policies: [
    {
      command: "all",
      roles: ["anonymous", "authenticated"],
      using: "false",
      check: "false",
    },
  ],
})
@Index({ properties: ["createdAt"] })
export class SystemAccount extends BaseEntity {
  /** Stable identity identifier. */
  @Field(() => ID, {
    description: "The system account's unique UUIDv7 identifier.",
  })
  declare id: Opt<string>;

  /** Name of the integration or background system. */
  @Property({ type: t.string })
  @Field(() => String, {
    description: "Human-readable name of the integration or background system.",
  })
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Disabling the account invalidates all its credentials. */
  @Property({ type: t.boolean, default: true })
  @Field(() => Boolean, {
    description:
      "Whether this system account is enabled; when false, all of its API keys are rejected.",
  })
  enabled: Opt<boolean> = true;

  /** Explicit maximum grants for credentials owned by this account. */
  @Property({ type: t.array, defaultRaw: "'{}'" })
  @Field(() => [SystemAccountPermission], {
    description:
      "Explicit platform permission ceiling granted to this system account.",
  })
  permissions: Opt<string[]> = [];

  /** Audit reference; deleting the creator leaves the system identity intact. */
  @ManyToOne(() => User, { ref: true, nullable: true, deleteRule: "set null" })
  @HideField()
  createdBy?: Ref<User> | null = null;

  /**
   * Identifier of the administrator recorded for audit.
   * @returns Creator identifier, or null when it is unavailable.
   */
  @Field(() => ID, {
    nullable: true,
    description:
      "UUID of the platform administrator who created this system account, or null if deleted or unavailable.",
  })
  get createdById(): string | null {
    return this.createdBy?.id ?? null;
  }

  /** Creation timestamp. */
  @Field(() => Date, {
    description: "When the system account was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** Last modification timestamp. */
  @Field(() => Date, {
    description: "When the system account was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;
}
