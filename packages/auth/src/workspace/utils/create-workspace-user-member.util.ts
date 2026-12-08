import { subject } from "@casl/ability";
import type { EntityManager } from "@mikro-orm/core";
import { ConflictException } from "@nestjs/common";

import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import type { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { normalizeAuthPermissions } from "../../core/utils/normalize-auth-permissions.util.js";
import { DEFAULT_WORKSPACE_ROLE } from "../constants/workspace.constants.js";
import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import type { AddWorkspaceMemberOptions } from "../interfaces/add-workspace-member-options.interface.js";
import { lockWorkspace } from "./lock-workspace.util.js";
import { normalizeWorkspaceGrantedRoles } from "./normalize-workspace-granted-roles.util.js";

/**
 * Validates and persists a user workspace membership while canceling pending invitations.
 * @param em - Entity manager used for persistence.
 * @param authOptions - Authentication module configuration.
 * @param workspace - Workspace that scopes this membership.
 * @param user - User being added to the workspace.
 * @param input - Requested roles and permissions for the membership.
 * @returns Created workspace membership.
 */
export async function createWorkspaceUserMember(
  em: EntityManager,
  authOptions: AuthModuleOptions,
  workspace: Workspace,
  user: User,
  input: AddWorkspaceMemberOptions = {},
): Promise<WorkspaceMember> {
  assertCurrentWorkspace(workspace);
  authorize(
    "write",
    subject("WorkspaceMember", {
      workspaceId: workspace.id,
      type: WorkspaceMemberType.USER,
    }),
  );
  const { permissions: availablePermissions } = resolveAuthCatalog(
    authOptions,
    "workspace",
  );
  const permissions = normalizeAuthPermissions(
    input.permissions ?? [],
    availablePermissions,
    "Workspace member",
  );
  assertCanGrantPermissions(authOptions, "workspace", permissions);
  const defaultRole =
    authOptions.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE;
  const roles = normalizeWorkspaceGrantedRoles(
    authOptions,
    input.roles ?? [defaultRole],
  );
  return await em.transactional(
    async (tx) => {
      await lockWorkspace(tx, workspace);
      const existing = await tx.findOne(
        WorkspaceMember,
        { user, workspace },
        { filters: false },
      );
      if (existing) {
        throw new ConflictException("User is already a member");
      }
      const member = tx.create(WorkspaceMember, {
        name: user.name,
        email: user.email.trim().toLowerCase(),
        permissions,
        roles,
        status: "ACTIVE",
        user,
        workspace,
      });
      authorize("write", member);
      await tx.persist(member).flush();
      await tx.nativeUpdate(
        WorkspaceInvitation,
        {
          email: user.email.trim().toLowerCase(),
          status: "pending",
          workspace,
        },
        { status: "canceled" },
      );
      return member;
    },
    { clear: true },
  );
}
