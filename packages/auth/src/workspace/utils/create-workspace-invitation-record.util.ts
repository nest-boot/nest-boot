import {
  type EntityManager,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";

import { authorize } from "../../common/utils/authorize.util.js";
import type { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { DEFAULT_WORKSPACE_ROLE } from "../constants/workspace.constants.js";
import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { CreateWorkspaceInvitationOptions } from "../interfaces/create-workspace-invitation-options.interface.js";
import { lockWorkspace } from "./lock-workspace.util.js";
import { normalizeWorkspaceGrantedRoles } from "./normalize-workspace-granted-roles.util.js";

interface CreateWorkspaceInvitationRecordOptions {
  em: EntityManager;
  authOptions: AuthModuleOptions;
  workspace: Workspace;
  inviter: User;
  input: CreateWorkspaceInvitationOptions;
  request?: Request;
  resolveUserId: (
    workspace: Workspace,
    inviter: User,
    email: string,
  ) => Promise<string | null>;
}

/**
 * Creates a pending workspace invitation and triggers optional email delivery.
 * @param options - Invitation creation inputs, persistence manager, and identity callback.
 * @returns Persisted workspace invitation.
 */
export async function createWorkspaceInvitationRecord(
  options: CreateWorkspaceInvitationRecordOptions,
): Promise<WorkspaceInvitation> {
  const { em, authOptions, workspace, inviter, input, request, resolveUserId } =
    options;
  assertCurrentWorkspace(workspace);
  assertCurrentUser(inviter);
  const email = input.email.trim().toLowerCase();
  const defaultRole =
    authOptions.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE;
  const roles = normalizeWorkspaceGrantedRoles(
    authOptions,
    input.roles ?? [defaultRole],
  );
  const expiresIn = input.expiresIn ?? 60 * 60 * 48;
  if (!Number.isSafeInteger(expiresIn) || expiresIn <= 0) {
    throw new BadRequestException(
      "Workspace invitation lifetime must be a positive integer",
    );
  }
  const sendWorkspaceInvitationEmail =
    authOptions.workspace?.sendWorkspaceInvitationEmail;
  if (sendWorkspaceInvitationEmail && em.isInTransaction()) {
    throw new BadRequestException(
      "Create invitations with email delivery outside an active transaction",
    );
  }
  let transactionResult: {
    created: WorkspaceInvitation;
    inviterWorkspaceMember: WorkspaceMember | null;
  };

  try {
    transactionResult = await em.transactional(
      async (tx) => {
        await lockWorkspace(tx, workspace);
        const now = new Date();
        const userId = await resolveUserId(workspace, inviter, email);
        const [member, invitation, inviterWorkspaceMember] = await Promise.all([
          userId
            ? tx.findOne(
                WorkspaceMember,
                { workspace, user: userId },
                { filters: false },
              )
            : Promise.resolve(null),
          tx.findOne(
            WorkspaceInvitation,
            {
              email,
              status: "pending",
              workspace,
            },
            { filters: false },
          ),
          sendWorkspaceInvitationEmail
            ? tx.findOne(
                WorkspaceMember,
                {
                  status: "ACTIVE",
                  user: inviter,
                  workspace,
                },
                { filters: false },
              )
            : Promise.resolve(null),
        ]);

        if (member) {
          throw new ConflictException("User is already a member");
        }
        if (invitation && invitation.expiresAt.getTime() > now.getTime()) {
          throw new ConflictException(
            "User is already invited to this workspace",
          );
        }
        if (sendWorkspaceInvitationEmail && !inviterWorkspaceMember) {
          throw new ForbiddenException(
            "WorkspaceInvitation sender is not an active workspace member",
          );
        }
        if (invitation) {
          invitation.status = "canceled";
          await tx.flush();
        }

        const created = tx.create(WorkspaceInvitation, {
          email,
          expiresAt: new Date(now.getTime() + expiresIn * 1000),
          inviter,
          roles,
          status: "pending",
          workspace,
        });
        authorize("write", created);
        await tx.persist(created).flush();
        return { created, inviterWorkspaceMember };
      },
      { clear: true },
    );
  } catch (error) {
    if (error instanceof UniqueConstraintViolationException) {
      throw new ConflictException("User is already invited to this workspace");
    }
    throw error;
  }

  const { created, inviterWorkspaceMember } = transactionResult;

  if (sendWorkspaceInvitationEmail && inviterWorkspaceMember) {
    const callbackInviter = Object.assign(
      new WorkspaceMember(),
      inviterWorkspaceMember,
      {
        user: inviter,
      },
    );

    try {
      await sendWorkspaceInvitationEmail(
        {
          email,
          id: created.id,
          invitation: created,
          inviter: callbackInviter,
          roles: [...created.roles],
          workspace,
        },
        request,
      );
    } catch (error) {
      await em.nativeUpdate(
        WorkspaceInvitation,
        {
          id: created.id,
          status: "pending",
        },
        { status: "canceled" },
      );
      throw error;
    }
  }

  return created;
}
