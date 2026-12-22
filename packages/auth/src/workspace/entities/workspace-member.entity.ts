import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import {
  BaseEntity,
  SearchableProperty,
  withPrimaryKeyType,
} from "@nest-boot/database";
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMemberStatus } from "../enums/workspace-member-status.enum.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import { WorkspacePermission } from "../enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../enums/workspace-role.enum.js";
import type { AuthWorkspaceMemberStatus } from "../types/auth-workspace-member-status.type.js";
import type { AuthWorkspaceMemberType } from "../types/auth-workspace-member-type.type.js";
// eslint-disable-next-line library-structure/no-runtime-cycle -- MikroORM resolves both sides of this bidirectional relation through deferred class callbacks.
import { Workspace } from "./workspace.entity.js";

/** Built-in WorkspaceMember entity with authentication persistence and access policies. */
@ObjectType({
  isAbstract: true,
  description:
    "A user membership or non-interactive service-account principal within a workspace.",
})
@Entity({
  policies: [
    // Allow users to read their own memberships across workspaces without granting writes.
    {
      command: "select",
      roles: ["authenticated"],
      using: withPrimaryKeyType(
        () => User,
        ({ user }, type) =>
          `"${user}" = nullif(current_setting('app.auth.user.id', true), '')::${type}`,
      ),
    },
    {
      command: "all",
      roles: ["authenticated"],
      using: withPrimaryKeyType(
        () => Workspace,
        ({ workspace }, type) =>
          `"${workspace}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type}`,
      ),
      check: withPrimaryKeyType(
        () => Workspace,
        ({ workspace }, type) =>
          `"${workspace}" = nullif(current_setting('app.auth.workspace.id', true), '')::${type}`,
      ),
    },
  ],
})
@Unique({ properties: ["user", "workspace"] })
@Index({ properties: ["createdAt"] })
@Index({ properties: ["user"] })
@Index({ properties: ["workspace"] })
export class WorkspaceMember extends BaseEntity {
  /** Primary key (auto-generated). */
  @Field(() => ID, {
    description: "The workspace member's unique identifier.",
  })
  declare id: Opt<string>;

  /** Display name shared inside this workspace, independent of the user profile. */
  @Property({ type: t.string })
  @Field(() => String, {
    description:
      "Display name of the member inside this workspace, independent of the global user profile.",
  })
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Non-unique contact email shared inside this workspace, independent of login identity. */
  @Property({ type: t.string, nullable: true })
  @Field(() => String, {
    nullable: true,
    description:
      "Contact email address shared inside this workspace, or null if unset (such as on service accounts).",
  })
  email?: string | null = null;

  /** WorkspaceMember roles used to resolve workspace permissions. */
  @Property({ type: t.array, defaultRaw: "'{member}'" })
  @Field(() => [WorkspaceRole], {
    description: "Workspace roles assigned to this member.",
  })
  roles: Opt<string[]> = ["member"];

  /** Whether this member represents a login user or a service account. */
  @Field(() => WorkspaceMemberType, {
    description:
      "Whether this member represents a human login user (`USER`) or an automation identity (`SERVICE_ACCOUNT`).",
  })
  @Enum({
    items: () => WorkspaceMemberType,
    generated: (columns) =>
      `(case when "${columns.user}" is null then 'SERVICE_ACCOUNT' else 'USER' end) stored`,
    onCreate: (member: Partial<WorkspaceMember>) =>
      member.user
        ? WorkspaceMemberType.USER
        : WorkspaceMemberType.SERVICE_ACCOUNT,
  })
  type!: Opt<AuthWorkspaceMemberType>;

  /** WorkspaceMember lifecycle status. */
  @Field(() => WorkspaceMemberStatus, {
    description: "Whether the workspace member is `ACTIVE` or `DISABLED`.",
  })
  @Enum({
    items: () => WorkspaceMemberStatus,
    default: WorkspaceMemberStatus.ACTIVE,
  })
  status: Opt<AuthWorkspaceMemberStatus> = WorkspaceMemberStatus.ACTIVE;

  /** Additional permissions granted inside the workspace. */
  @Property({ type: t.array, defaultRaw: "'{}'" })
  @Field(() => [WorkspacePermission], {
    description:
      "Additional explicit workspace permission overrides granted to this member.",
  })
  permissions: Opt<string[]> = [];

  /** Timestamp when the membership was created. */
  @Field(() => Date, {
    description: "When the workspace membership was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date, {
    description: "When the workspace membership was last updated, in UTC.",
  })
  declare updatedAt: Opt<Date>;

  /** Login user; service accounts have no user. */
  @ManyToOne(() => User, {
    ref: true,
    nullable: true,
    updateRule: "cascade",
    deleteRule: "cascade",
  })
  user?: Ref<User> | null;

  /** Workspace that owns this member. */
  @ManyToOne(() => Workspace, {
    ref: true,
    updateRule: "cascade",
    deleteRule: "cascade",
  })
  workspace!: Ref<Workspace>;

  /**
   * Workspace identifier available to serialized authorization conditions.
   * @returns Identifier of the associated workspace.
   */
  @Field(() => ID, {
    description: "ID of the workspace that owns this member.",
  })
  get workspaceId(): Opt<string> {
    return this.workspace.id;
  }
}
