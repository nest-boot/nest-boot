import { subject } from "@casl/ability";
import { type EntityManager, TransactionPropagation } from "@mikro-orm/core";
import { BadRequestException } from "@nestjs/common";

import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { normalizeAuthPermissions } from "../../core/utils/normalize-auth-permissions.util.js";
import { DEFAULT_WORKSPACE_ROLE } from "../constants/workspace.constants.js";
import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import type { AddWorkspaceMemberOptions } from "../interfaces/add-workspace-member-options.interface.js";
import { lockWorkspace } from "./lock-workspace.util.js";
import { normalizeWorkspaceGrantedRoles } from "./normalize-workspace-granted-roles.util.js";

/**
 * Validates and persists a workspace service account membership.
 * @param em - Entity manager used for persistence.
 * @param authOptions - Authentication module configuration.
 * @param workspace - Workspace that scopes this service account.
 * @param name - Display name for the service account.
 * @param input - Requested roles and permissions for the service account.
 * @returns Created service account membership.
 */
export async function createWorkspaceServiceAccountMember(
  em: EntityManager,
  authOptions: AuthModuleOptions,
  workspace: Workspace,
  name: string,
  input: AddWorkspaceMemberOptions = {},
): Promise<WorkspaceMember> {
  assertCurrentWorkspace(workspace);
  authorize(
    "write",
    subject("WorkspaceMember", {
      workspaceId: workspace.id,
      type: WorkspaceMemberType.SERVICE_ACCOUNT,
    }),
  );
  if (!name.trim() || name.trim().length > 255) {
    throw new BadRequestException(
      "A service account name is required (maximum 255 characters)",
    );
  }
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
  const roles =
    input.roles?.length === 0
      ? []
      : normalizeWorkspaceGrantedRoles(
          authOptions,
          input.roles ?? [defaultRole],
        );
  return await em.transactional(
    async (tx) => {
      await lockWorkspace(tx, workspace);
      const member = tx.create(WorkspaceMember, {
        name: name.trim(),
        user: null,
        email: null,
        roles,
        permissions,
        status: "ACTIVE",
        workspace,
      });
      authorize("write", member);
      await tx.persist(member).flush();
      return member;
    },
    { clear: true, propagation: TransactionPropagation.REQUIRED },
  );
}
