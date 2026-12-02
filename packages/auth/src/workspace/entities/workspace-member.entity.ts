import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Check,
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity, SearchableProperty } from "@nest-boot/database";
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
@ObjectType({ isAbstract: true })
@Entity({
  policies: [
    // Allow users to read their own memberships across workspaces without granting writes.
    {
      command: "select",
      roles: ["authenticated"],
      using: ({ user }) =>
        `"${user}" = nullif(current_setting('app.auth.user.id', true), '')::uuid`,
    },
    {
      command: "all",
      roles: ["authenticated"],
      using: ({ workspace }) =>
        `"${workspace}" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
      check: ({ workspace }) =>
        `"${workspace}" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    },
  ],
})
@Check<typeof WorkspaceMember>({
  name: "workspace_member_type_user_check",
  expression: (columns) =>
    `("${columns.type}" = 'USER' AND "${columns.user}" IS NOT NULL) OR ("${columns.type}" = 'SERVICE_ACCOUNT' AND "${columns.user}" IS NULL)`,
})
@Unique({ properties: ["user", "workspace"] })
@Index({ properties: ["createdAt"] })
@Index({ properties: ["user"] })
@Index({ properties: ["workspace"] })
export class WorkspaceMember extends BaseEntity {
  /** Primary key (UUID v7, auto-generated). */
  @Field(() => ID)
  declare id: Opt<string>;

  /** Display name shared inside this workspace, independent of the user profile. */
  @Property({ type: t.string })
  @Field(() => String)
  name!: string;

  /** Tokenized display name used only for indexed search. */
  @SearchableProperty({ properties: "name", nullable: true })
  @HideField()
  searchableName?: string | null;

  /** Non-unique contact email shared inside this workspace, independent of login identity. */
  @Property({ type: t.string, nullable: true })
  @Field(() => String, { nullable: true })
  email?: string | null = null;

  /** WorkspaceMember roles used to resolve workspace permissions. */
  @Property({ type: t.array, defaultRaw: "'{member}'" })
  @Field(() => [WorkspaceRole])
  roles: Opt<string[]> = ["member"];

  /** Whether this member represents a login user or a service account. */
  @Field(() => WorkspaceMemberType)
  @Enum({ items: () => WorkspaceMemberType, default: WorkspaceMemberType.USER })
  type: Opt<AuthWorkspaceMemberType> = WorkspaceMemberType.USER;

  /** WorkspaceMember lifecycle status. */
  @Field(() => WorkspaceMemberStatus)
  @Enum({
    items: () => WorkspaceMemberStatus,
    default: WorkspaceMemberStatus.ACTIVE,
  })
  status: Opt<AuthWorkspaceMemberStatus> = WorkspaceMemberStatus.ACTIVE;

  /** Additional permissions granted inside the workspace. */
  @Property({ type: t.array, defaultRaw: "'{}'" })
  @Field(() => [WorkspacePermission])
  permissions: Opt<string[]> = [];

  /** Timestamp when the membership was created. */
  @Field(() => Date)
  declare createdAt: Opt<Date>;

  /** Timestamp of the last update. */
  @Field(() => Date)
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
  @Field(() => ID)
  get workspaceId(): Opt<string> {
    return this.workspace.id;
  }
}
