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
@ObjectType({ isAbstract: true })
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
  @Field(() => ID)
  declare id: Opt<string>;

  /** Name of the integration or background system. */
  @Property({ type: t.string })
  @Field(() => String)
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Disabling the account invalidates all its credentials. */
  @Property({ type: t.boolean, default: true })
  @Field(() => Boolean)
  enabled: Opt<boolean> = true;

  /** Explicit maximum grants for credentials owned by this account. */
  @Property({ type: t.array, defaultRaw: "'{}'" })
  @Field(() => [SystemAccountPermission])
  permissions: Opt<string[]> = [];

  /** Audit reference; deleting the creator leaves the system identity intact. */
  @ManyToOne(() => User, { ref: true, nullable: true, deleteRule: "set null" })
  @HideField()
  createdBy?: Opt<Ref<User>> | null = null;

  /**
   * Identifier of the administrator recorded for audit.
   * @returns Creator identifier, or null when it is unavailable.
   */
  @Field(() => ID, { nullable: true })
  get createdById(): Opt<string> | null {
    return this.createdBy?.id ?? null;
  }

  /** Creation timestamp. */
  @Field(() => Date)
  declare createdAt: Opt<Date>;

  /** Last modification timestamp. */
  @Field(() => Date)
  declare updatedAt: Opt<Date>;
}
