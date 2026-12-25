import { type Opt, type Ref, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity, withPrimaryKeyType } from "@nest-boot/database";
import { Field, ID, ObjectType } from "@nest-boot/graphql";

import { User } from "../../core/entities/user.entity.js";
import { WorkspaceInvitationStatus } from "../enums/workspace-invitation-status.enum.js";
import { WorkspaceRole } from "../enums/workspace-role.enum.js";
import type { AuthWorkspaceInvitationStatus } from "../types/auth-workspace-invitation-status.type.js";
import { Workspace } from "./workspace.entity.js";

/** Built-in WorkspaceInvitation entity with authentication persistence and access policies. */
@ObjectType({
  isAbstract: true,
  description:
    "An email invitation authorizing a recipient to join a workspace with pre-assigned roles.",
})
@Entity({
  policies: [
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
    {
      name: "workspace_invitation_recipient_select_policy",
      command: "select",
      roles: ["authenticated"],
      // Recipients need not be workspace members; this policy grants reads only, not writes.
      using: withPrimaryKeyType(
        () => User,
        ({ email }, type) =>
          `"${email}" = (select lower("recipient"."email") from "user" as "recipient" where "recipient"."id" = nullif(current_setting('app.auth.user.id', true), '')::${type})`,
      ),
    },
  ],
})
@Index({ properties: ["createdAt"] })
@Index({ properties: ["email"] })
@Index({ properties: ["status"] })
@Index({ properties: ["workspace"] })
@Unique({
  properties: ["email", "workspace"],
  where: { status: WorkspaceInvitationStatus.PENDING },
})
export class WorkspaceInvitation extends BaseEntity {
  /** Primary key (auto-generated). */
  @Field(() => ID, {
    description: "The workspace invitation's unique identifier.",
  })
  declare id: Opt<string>;

  /** Email address allowed to accept the invitation. */
  @Property({
    type: t.string,
  })
  @Field(() => String, {
    description:
      "Email address of the invited recipient allowed to accept the invitation.",
  })
  email!: string;

  /** Roles granted to the member after acceptance. */
  @Property({ type: t.array, defaultRaw: "'{member}'" })
  @Field(() => [WorkspaceRole], {
    description:
      "Workspace roles that will be assigned to the member when the invitation is accepted.",
  })
  roles: Opt<string[]> = ["member"];

  /** WorkspaceInvitation lifecycle status. */
  @Field(() => WorkspaceInvitationStatus, {
    description:
      "Current status of the invitation (`PENDING`, `ACCEPTED`, `REJECTED`, or `CANCELED`).",
  })
  @Enum({
    items: () => WorkspaceInvitationStatus,
    default: WorkspaceInvitationStatus.PENDING,
  })
  status: Opt<AuthWorkspaceInvitationStatus> =
    WorkspaceInvitationStatus.PENDING;

  /** Time after which the invitation can no longer be accepted. */
  @Property({
    type: t.datetime,
    length: 3,
  })
  @Field(() => Date, {
    description:
      "When the invitation expires and can no longer be accepted, in UTC.",
  })
  expiresAt!: Date;

  /** Timestamp when the invitation was created. */
  @Field(() => Date, {
    description: "When the invitation was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  /** User that created the invitation. */
  @ManyToOne(() => User, {
    ref: true,
    updateRule: "cascade",
    deleteRule: "cascade",
  })
  inviter!: Ref<User>;

  /** Workspace to which the recipient was invited. */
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
    description: "ID of the workspace to which the recipient was invited.",
  })
  get workspaceId(): Opt<string> {
    return this.workspace.id;
  }
}
