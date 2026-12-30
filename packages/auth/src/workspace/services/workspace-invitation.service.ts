import { EntityManager, Reference } from "@mikro-orm/core";
import type {
  ConnectionResult,
  Count,
  CountArgsInterface,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { can } from "../../common/utils/can.util.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { User } from "../../core/entities/user.entity.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { WorkspaceInvitationConnection } from "../dtos/workspace-invitation.connection.js";
import type { WorkspaceInvitationConnectionArgs } from "../dtos/workspace-invitation-connection.args.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceInvitationStatus } from "../enums/workspace-invitation-status.enum.js";
import type { AcceptWorkspaceInvitationResult } from "../interfaces/accept-workspace-invitation-result.interface.js";
import type { CreateWorkspaceInvitationOptions } from "../interfaces/create-workspace-invitation-options.interface.js";
import { WorkspaceRepository } from "../repositories/workspace.repository.js";
import { WorkspaceInvitationRepository } from "../repositories/workspace-invitation.repository.js";
import { WorkspaceInvitationLifecycleService } from "./workspace-invitation-lifecycle.service.js";

/** Workspace invitation queries and lifecycle operations. */
@Injectable()
export class WorkspaceInvitationService {
  /**
   * Creates a workspace invitation domain service.
   * @param userRepository - Repository for user records.
   * @param workspaceRepository - Repository for workspace records.
   * @param workspaceInvitationRepository - Repository for workspace invitation records.
   * @param em - Entity manager used for persistence.
   * @param workspaceInvitationLifecycleService - Internal collaborator for invitation creation and status transitions.
   */
  constructor(
    private readonly userRepository: UserRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly workspaceInvitationRepository: WorkspaceInvitationRepository,
    protected readonly em: EntityManager,
    private readonly workspaceInvitationLifecycleService: WorkspaceInvitationLifecycleService,
  ) {}

  /**
   * Creates a pending workspace invitation.
   * @param workspace - The workspace that scopes this operation.
   * @param inviter - User who sends the invitation.
   * @param input - Requested field values for the operation.
   * @param request - Incoming HTTP request.
   * @returns Persisted invitation.
   */
  @PreAuthorize("write", WorkspaceInvitation)
  async createWorkspaceInvitation(
    workspace: Workspace,
    inviter: User,
    input: CreateWorkspaceInvitationOptions,
    request?: Request,
  ): Promise<WorkspaceInvitation> {
    return await this.workspaceInvitationLifecycleService.createWorkspaceInvitation(
      workspace,
      inviter,
      input,
      request,
    );
  }

  /**
   * Resolves only the login identity needed for invitation membership checks.
   * Infrastructure isolates this lookup; invitation writes retain request RLS.
   * An unregistered email is a valid invitation recipient.
   * @param workspace - The workspace that scopes this operation.
   * @param inviter - User who sends the invitation.
   * @param email - Email address used to identify the user.
   * @returns Identifier of the user with the invitation email, or null.
   * @internal
   */
  async getUserIdForWorkspaceInvitation(
    workspace: Workspace,
    inviter: User,
    email: string,
  ): Promise<string | null> {
    return await this.workspaceInvitationLifecycleService.getUserIdForWorkspaceInvitation(
      workspace,
      inviter,
      email,
    );
  }

  /**
   * Finds an invitation after recipient or workspace authorization, preserving RLS.
   * @param id - Identifier of the record to access.
   * @returns Accessible invitation, or null if it does not exist.
   */
  async getWorkspaceInvitation(
    id: string,
  ): Promise<WorkspaceInvitation | null> {
    const recipientSession =
      RequestContext.isActive() &&
      RequestContext.get(User) &&
      !getCurrentAccessCredential();
    if (!recipientSession && !can("read", WorkspaceInvitation)) {
      throw new ForbiddenException("WorkspaceInvitation read access denied");
    }
    const invitation = await this.workspaceInvitationRepository.findOne(
      { id },
      { refresh: true },
    );
    if (invitation) {
      this.assertWorkspaceInvitationReadAccess(invitation);
    }
    return invitation;
  }

  /**
   * Resolves the inviter through an authorized invitation without bypassing RLS.
   * @param invitation - WorkspaceInvitation being inspected or changed.
   * @returns User who sent the invitation.
   */
  async getWorkspaceInvitationInviter(
    invitation: WorkspaceInvitation,
  ): Promise<User> {
    const current = await this.getWorkspaceInvitationForRelation(invitation);
    const actor = RequestContext.isActive() ? RequestContext.get(User) : null;
    const self =
      !getCurrentAccessCredential() && actor?.id === current.inviter.id;
    if (!self) {
      authorize("read", User);
    }
    const user = await this.userRepository.findOne(
      { id: current.inviter.id },
      { refresh: true },
    );
    if (!user) {
      throw new NotFoundException("WorkspaceInvitation inviter not found");
    }
    if (!self) {
      authorize("read", user);
    }
    return user;
  }

  /**
   * Resolves the workspace through an authorized invitation without requiring membership.
   * @param invitation - WorkspaceInvitation being inspected or changed.
   * @returns Workspace to which the invitation grants membership.
   */
  async getWorkspaceInvitationWorkspace(
    invitation: WorkspaceInvitation,
  ): Promise<Workspace> {
    const current = await this.getWorkspaceInvitationForRelation(invitation);
    const workspace = await this.workspaceRepository.findOne(
      { id: current.workspace.id },
      { refresh: true },
    );
    if (!workspace) {
      throw new NotFoundException("WorkspaceInvitation workspace not found");
    }
    return workspace;
  }

  private async getWorkspaceInvitationForRelation(
    invitation: WorkspaceInvitation,
  ): Promise<WorkspaceInvitation> {
    this.assertWorkspaceInvitationReadAccess(invitation);
    // Re-read through this manager: a mutation may return entities/references
    // hydrated by the isolated authentication context, or an older identity.
    const current = await this.workspaceInvitationRepository.findOne(
      { id: invitation.id },
      { refresh: true },
    );
    if (!current) {
      throw new NotFoundException("Workspace invitation not found");
    }
    this.assertWorkspaceInvitationReadAccess(current);
    return current;
  }

  private assertWorkspaceInvitationReadAccess(
    invitation: WorkspaceInvitation,
  ): void {
    const user = RequestContext.isActive() ? RequestContext.get(User) : null;
    if (
      invitation.email.toLowerCase() === user?.email?.toLowerCase() &&
      !getCurrentAccessCredential()
    ) {
      return;
    }
    assertCurrentWorkspace(Reference.unwrapReference(invitation.workspace));
    authorize("read", invitation);
  }

  /**
   * Finds an invitation when it is addressed to the supplied user.
   * @param id - Identifier of the record to access.
   * @param user - The user whose account is being accessed.
   * @returns Accessible invitation addressed to the user, or null.
   */
  async getWorkspaceInvitationByUser(
    id: string,
    user: User,
  ): Promise<WorkspaceInvitation | null> {
    assertUserSession(user);
    return await this.workspaceInvitationRepository.findOne({
      id,
      email: user.email.toLowerCase(),
    });
  }

  /**
   * Finds an invitation owned by the supplied workspace.
   * @param id - Identifier of the record to access.
   * @param workspace - The workspace that scopes this operation.
   * @returns Accessible invitation in the workspace, or null.
   */
  @PreAuthorize("read", WorkspaceInvitation)
  @PostAuthorize("read")
  async getWorkspaceInvitationByWorkspace(
    id: string,
    workspace: Workspace,
  ): Promise<WorkspaceInvitation | null> {
    assertCurrentWorkspace(workspace);
    return await this.workspaceInvitationRepository.findOne({
      id,
      workspace,
    });
  }

  /**
   * Paginates invitations for the selected workspace after authorization.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated invitations belonging to the workspace.
   */
  @PreAuthorize("read", WorkspaceInvitation)
  async getWorkspaceInvitationConnectionByWorkspace(
    workspace: Workspace,
    args: WorkspaceInvitationConnectionArgs,
  ): Promise<ConnectionResult<WorkspaceInvitation>> {
    assertCurrentWorkspace(workspace);
    const connection = await WorkspaceInvitationConnection.find(args, {
      where: { workspace },
    });
    for (const { node } of connection.edges) {
      authorize("read", node);
    }
    return connection;
  }

  /**
   * Paginates unexpired pending invitations addressed to the current user.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated invitations addressed to the user.
   */
  async getWorkspaceInvitationConnectionByUser(
    user: User,
    args: WorkspaceInvitationConnectionArgs,
  ): Promise<ConnectionResult<WorkspaceInvitation>> {
    return await WorkspaceInvitationConnection.find(args, {
      where: this.pendingForUser(user),
    });
  }

  /**
   * Counts pending invitations visible to their recipient.
   * @param user - Current recipient.
   * @param args - Search and filter criteria.
   * @returns Bounded count of matching invitations.
   */
  async getWorkspaceInvitationCountByUser(
    user: User,
    args: CountArgsInterface<WorkspaceInvitation>,
  ): Promise<Count> {
    return await WorkspaceInvitationConnection.count(args, {
      where: this.pendingForUser(user),
    });
  }

  private pendingForUser(user: User) {
    assertUserSession(user);
    return {
      email: user.email.toLowerCase(),
      expiresAt: { $gt: new Date() },
      status: WorkspaceInvitationStatus.PENDING,
    };
  }

  /**
   * Accepts a pending invitation and creates an active membership.
   * @param user - The user whose account is being accessed.
   * @param invitationId - Identifier of the invitation to accept.
   * @returns Accepted invitation and its resulting membership.
   */
  async acceptWorkspaceInvitation(
    user: User,
    invitationId: string,
  ): Promise<AcceptWorkspaceInvitationResult | null> {
    return await this.workspaceInvitationLifecycleService.acceptWorkspaceInvitation(
      user,
      invitationId,
    );
  }

  /**
   * Cancels a pending invitation.
   * @param invitation - WorkspaceInvitation being inspected or changed.
   * @returns Canceled invitation.
   */
  @PreAuthorize("write", WorkspaceInvitation)
  async cancelWorkspaceInvitation(
    invitation: WorkspaceInvitation | string,
  ): Promise<WorkspaceInvitation> {
    return await this.workspaceInvitationLifecycleService.cancelWorkspaceInvitation(
      invitation,
    );
  }

  /**
   * Rejects an invitation after verifying the invited user's email.
   * @param user - The user whose account is being accessed.
   * @param invitation - WorkspaceInvitation being inspected or changed.
   * @returns Rejected invitation.
   */
  async rejectWorkspaceInvitation(
    user: User,
    invitation: WorkspaceInvitation | string,
  ): Promise<WorkspaceInvitation> {
    return await this.workspaceInvitationLifecycleService.rejectWorkspaceInvitation(
      user,
      invitation,
    );
  }
}
