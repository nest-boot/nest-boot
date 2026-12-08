import { type EntityManager, LockMode, Reference } from "@mikro-orm/core";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";

import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import type { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { normalizeAuthRoles } from "../../core/utils/normalize-auth-roles.util.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { AcceptWorkspaceInvitationResult } from "../interfaces/accept-workspace-invitation-result.interface.js";
import { lockWorkspace } from "./lock-workspace.util.js";

/**
 * Accepts a pending invitation and creates an active workspace membership atomically.
 * @param em - Entity manager used for persistence.
 * @param authOptions - Authentication module configuration.
 * @param user - Authenticated user accepting the invitation.
 * @param invitationId - Identifier of the invitation to accept.
 * @returns Accepted invitation and its resulting membership, or null if not found.
 */
export async function acceptWorkspaceInvitationRecord(
  em: EntityManager,
  authOptions: AuthModuleOptions,
  user: User,
  invitationId: string,
): Promise<AcceptWorkspaceInvitationResult | null> {
  return await runAuthQuery(em, async (queryEm) => {
    assertUserSession(user);
    return await queryEm.transactional(
      async (tx) => {
        const invitation = await tx.findOne(
          WorkspaceInvitation,
          { id: invitationId },
          {
            filters: false,
            populate: ["workspace"],
          },
        );
        if (!invitation) {
          return null;
        }
        if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
          throw new ForbiddenException(
            "Workspace invitation belongs to another email address",
          );
        }
        // All membership/invitation creation takes the workspace lock first.
        // Refresh the invitation only afterwards so direct addition and deletion
        // cannot race acceptance or acquire these locks in the opposite order.
        const workspace = Reference.unwrapReference(invitation.workspace);
        await lockWorkspace(tx, workspace);
        await tx.refreshOrFail(invitation, {
          filters: false,
          lockMode: LockMode.PESSIMISTIC_WRITE,
          populate: [],
        });
        if (invitation.status !== "pending") {
          throw new BadRequestException("Workspace invitation is not pending");
        }
        if (invitation.expiresAt.getTime() <= Date.now()) {
          throw new BadRequestException("Workspace invitation has expired");
        }
        if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
          throw new ForbiddenException(
            "Workspace invitation belongs to another email address",
          );
        }

        const existing = await tx.findOne(
          WorkspaceMember,
          { user, workspace },
          { filters: false },
        );
        if (existing) {
          throw new ConflictException("User is already a member");
        }

        const { roles } = resolveAuthCatalog(authOptions, "workspace");
        const member = tx.create(WorkspaceMember, {
          name: user.name,
          email: user.email.trim().toLowerCase(),
          permissions: [],
          roles: normalizeAuthRoles(invitation.roles, roles),
          status: "ACTIVE",
          user,
          workspace,
        });
        invitation.status = "accepted";
        await tx.persist(member).flush();
        return { invitation, member };
      },
      { clear: true },
    );
  });
}
