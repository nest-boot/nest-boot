import {
  EntityManager,
  LockMode,
  Reference,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { copyIdentity } from "../../common/utils/copy-identity.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { normalizeAuthRoles } from "../../core/utils/normalize-auth-roles.util.js";
import { DEFAULT_WORKSPACE_ROLE } from "../constants/workspace.constants.js";
import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import type { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceInvitationStatus } from "../enums/workspace-invitation-status.enum.js";
import type { AcceptWorkspaceInvitationResult } from "../interfaces/accept-workspace-invitation-result.interface.js";
import type { CreateWorkspaceInvitationOptions } from "../interfaces/create-workspace-invitation-options.interface.js";
import { WorkspaceRepository } from "../repositories/workspace.repository.js";
import { WorkspaceInvitationRepository } from "../repositories/workspace-invitation.repository.js";
import { WorkspaceMemberRepository } from "../repositories/workspace-member.repository.js";
import type { AuthWorkspaceInvitationStatus } from "../types/auth-workspace-invitation-status.type.js";
import { normalizeWorkspaceGrantedRoles } from "../utils/normalize-workspace-granted-roles.util.js";

/** Internal collaborator managing workspace invitation creation, delivery, and transitions. */
@Injectable()
export class WorkspaceInvitationLifecycleService {
  /**
   * Creates a new WorkspaceInvitationLifecycleService instance.
   * @param userRepository - Repository for user records.
   * @param workspaceRepository - Locks the workspace while its child records are updated.
   * @param workspaceInvitationRepository - Repository for workspace invitation records.
   * @param workspaceMemberRepository - Repository for workspace member records.
   * @param em - Entity manager used for workspace persistence.
   * @param authOptions - Authentication module configuration.
   */
  constructor(
    private readonly userRepository: UserRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly workspaceInvitationRepository: WorkspaceInvitationRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
  ) {}

  /**
   * Creates a pending workspace invitation and triggers optional email delivery.
   * @param workspace - Workspace that scopes this operation.
   * @param inviter - User who sends the invitation.
   * @param input - Requested field values for the invitation.
   * @param request - Incoming HTTP request.
   * @returns Persisted workspace invitation.
   */
  async createWorkspaceInvitation(
    workspace: Workspace,
    inviter: User,
    input: CreateWorkspaceInvitationOptions,
    request?: Request,
  ): Promise<WorkspaceInvitation> {
    assertCurrentWorkspace(workspace);
    assertCurrentUser(inviter);
    const email = input.email.trim().toLowerCase();
    const defaultRole =
      this.authOptions.features?.workspace?.defaultRole ??
      DEFAULT_WORKSPACE_ROLE;
    const roles = normalizeWorkspaceGrantedRoles(
      this.authOptions,
      input.roles ?? [defaultRole],
    );
    const expiresIn = input.expiresIn ?? 60 * 60 * 48;
    if (!Number.isSafeInteger(expiresIn) || expiresIn <= 0) {
      throw new BadRequestException(
        "Workspace invitation lifetime must be a positive integer",
      );
    }
    const sendWorkspaceInvitationEmail =
      this.authOptions.workspace?.sendWorkspaceInvitationEmail;
    if (sendWorkspaceInvitationEmail && this.em.isInTransaction()) {
      throw new BadRequestException(
        "Create invitations with email delivery outside an active transaction",
      );
    }
    let transactionResult: {
      created: WorkspaceInvitation;
      inviterWorkspaceMember: WorkspaceMember | null;
    };

    try {
      transactionResult = await this.em.transactional(
        async (tx) => {
          await this.workspaceRepository.lockForUpdate(workspace, tx);
          const now = new Date();
          const userId = await this.getUserIdForWorkspaceInvitation(
            workspace,
            inviter,
            email,
          );
          const [member, invitation, inviterWorkspaceMember] =
            await Promise.all([
              userId
                ? this.workspaceMemberRepository.findOne(
                    { workspace, user: userId },
                    { filters: false },
                  )
                : Promise.resolve(null),
              this.workspaceInvitationRepository.findOne(
                {
                  email,
                  status: WorkspaceInvitationStatus.PENDING,
                  workspace,
                },
                { filters: false },
              ),
              sendWorkspaceInvitationEmail
                ? this.workspaceMemberRepository.findOne(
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
            invitation.status = WorkspaceInvitationStatus.CANCELED;
            await tx.flush();
          }

          const created = this.workspaceInvitationRepository.create({
            email,
            expiresAt: new Date(now.getTime() + expiresIn * 1000),
            inviter,
            roles,
            status: WorkspaceInvitationStatus.PENDING,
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
        throw new ConflictException(
          "User is already invited to this workspace",
        );
      }
      throw error;
    }

    const { created, inviterWorkspaceMember } = transactionResult;

    if (sendWorkspaceInvitationEmail && inviterWorkspaceMember) {
      const callbackInviter = Object.assign(
        copyIdentity(inviterWorkspaceMember),
        { user: inviter },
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
        await this.workspaceInvitationRepository.closePending(
          { id: created.id },
          WorkspaceInvitationStatus.CANCELED,
        );
        throw error;
      }
    }

    return created;
  }

  /**
   * Resolves only the login identity needed for invitation membership checks.
   * @param workspace - Workspace that scopes this operation.
   * @param inviter - User who sends the invitation.
   * @param email - Email address used to identify the user.
   * @returns Identifier of the user with the invitation email, or null.
   */
  @PreAuthorize("write", WorkspaceInvitation)
  async getUserIdForWorkspaceInvitation(
    workspace: Workspace,
    inviter: User,
    email: string,
  ): Promise<string | null> {
    assertCurrentWorkspace(workspace);
    assertCurrentUser(inviter);
    return await this.userRepository.findIdForWorkspaceInvitation(email);
  }

  /**
   * Accepts a pending invitation and creates an active workspace membership atomically.
   * @param user - Authenticated user accepting the invitation.
   * @param invitationId - Identifier of the invitation to accept.
   * @returns Accepted invitation and its resulting membership, or null if not found.
   */
  async acceptWorkspaceInvitation(
    user: User,
    invitationId: string,
  ): Promise<AcceptWorkspaceInvitationResult | null> {
    return await runAuthQuery(this.em, async (queryEm) => {
      assertUserSession(user);
      return await queryEm.transactional(
        async (tx) => {
          const invitation = await this.workspaceInvitationRepository.findOne(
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
          await this.workspaceRepository.lockForUpdate(workspace, tx);
          await tx.refreshOrFail(invitation, {
            filters: false,
            lockMode: LockMode.PESSIMISTIC_WRITE,
            populate: [],
          });
          assertPending(invitation.status);
          if (invitation.expiresAt.getTime() <= Date.now()) {
            throw new BadRequestException("Workspace invitation has expired");
          }
          if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
            throw new ForbiddenException(
              "Workspace invitation belongs to another email address",
            );
          }

          const existing = await this.workspaceMemberRepository.findOne(
            { user, workspace },
            { filters: false },
          );
          if (existing) {
            throw new ConflictException("User is already a member");
          }

          const { roles } = resolveAuthCatalog(this.authOptions, "workspace");
          const member = this.workspaceMemberRepository.create({
            name: user.name,
            email: user.email.trim().toLowerCase(),
            permissions: [],
            roles: normalizeAuthRoles(invitation.roles, roles),
            status: "ACTIVE",
            user,
            workspace,
          });
          invitation.status = WorkspaceInvitationStatus.ACCEPTED;
          await tx.persist(member).flush();
          return { invitation, member };
        },
        { clear: true },
      );
    });
  }

  /**
   * Cancels a pending workspace invitation.
   * @param invitation - Workspace invitation or identifier to cancel.
   * @returns Canceled workspace invitation.
   */
  async cancelWorkspaceInvitation(
    invitation: WorkspaceInvitation | string,
  ): Promise<WorkspaceInvitation> {
    const resolved = await this.resolveInvitationForAction(invitation);
    const workspace = Reference.unwrapReference(resolved.workspace);
    assertCurrentWorkspace(workspace);
    authorize("write", resolved);
    assertPending(resolved.status);
    const updated = await this.workspaceInvitationRepository.closePending(
      { id: resolved.id, workspace },
      WorkspaceInvitationStatus.CANCELED,
    );
    if (updated !== 1) {
      throw new BadRequestException("Workspace invitation is not pending");
    }
    resolved.status = WorkspaceInvitationStatus.CANCELED;
    return resolved;
  }

  /**
   * Rejects an invitation after verifying the invited user's email.
   * @param user - User rejecting the invitation.
   * @param invitation - Workspace invitation or identifier to reject.
   * @returns Rejected workspace invitation.
   */
  async rejectWorkspaceInvitation(
    user: User,
    invitation: WorkspaceInvitation | string,
  ): Promise<WorkspaceInvitation> {
    return await runAuthQuery(this.em, async () => {
      assertUserSession(user);
      const resolved = await this.resolveInvitationForAction(invitation);
      if (resolved.email.toLowerCase() !== user.email.trim().toLowerCase()) {
        throw new ForbiddenException(
          "Workspace invitation belongs to another email address",
        );
      }
      assertPending(resolved.status);
      const updated = await this.workspaceInvitationRepository.closePending(
        { id: resolved.id, email: user.email.trim().toLowerCase() },
        WorkspaceInvitationStatus.REJECTED,
      );
      if (updated !== 1) {
        throw new BadRequestException("Workspace invitation is not pending");
      }
      resolved.status = WorkspaceInvitationStatus.REJECTED;
      return resolved;
    });
  }

  private async resolveInvitationForAction(
    invitation: WorkspaceInvitation | string,
  ): Promise<WorkspaceInvitation> {
    if (typeof invitation !== "string") {
      return invitation;
    }
    const entity = await this.workspaceInvitationRepository.findOne(
      { id: invitation },
      { populate: ["workspace"], refresh: true },
    );
    if (!entity) {
      throw new NotFoundException("Workspace invitation not found");
    }
    return entity;
  }
}

/**
 * Checks the invitation state before an accept, cancel or reject operation.
 * @param status - Current invitation status.
 * @throws {BadRequestException} If the invitation has already been resolved.
 */
function assertPending(status: AuthWorkspaceInvitationStatus): void {
  if (status !== "PENDING") {
    throw new BadRequestException("Workspace invitation is not pending");
  }
}
