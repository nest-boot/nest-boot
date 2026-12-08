import { EntityManager, Reference } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import {
  type ConnectionArgsInterface,
  ConnectionManager,
  type ConnectionResult,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { can } from "../../common/utils/can.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { WorkspaceInvitationConnection } from "../dtos/workspace-invitation.connection.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import type { AcceptWorkspaceInvitationResult } from "../interfaces/accept-workspace-invitation-result.interface.js";
import type { CreateWorkspaceInvitationOptions } from "../interfaces/create-workspace-invitation-options.interface.js";
import { acceptWorkspaceInvitationRecord } from "../utils/accept-workspace-invitation-record.util.js";
import { createWorkspaceInvitationRecord } from "../utils/create-workspace-invitation-record.util.js";
import { readInvitationIdentity } from "../utils/read-invitation-identity.util.js";

/** Workspace invitation queries and lifecycle operations. */
@Injectable()
export class WorkspaceInvitationService {
  /**
   * Creates a workspace invitation domain service.
   * @param em - Entity manager used for persistence.
   * @param authOptions - Authentication module configuration.
   */
  constructor(
    /** MikroORM entity manager used for workspace persistence. */
    protected readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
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
    return await createWorkspaceInvitationRecord({
      em: this.em,
      authOptions: this.authOptions,
      workspace,
      inviter,
      input,
      request,
      resolveUserId: this.getUserIdForWorkspaceInvitation.bind(this),
    });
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
  @PreAuthorize("write", WorkspaceInvitation)
  async getUserIdForWorkspaceInvitation(
    workspace: Workspace,
    inviter: User,
    email: string,
  ): Promise<string | null> {
    assertCurrentWorkspace(workspace);
    assertCurrentUser(inviter);
    return await readInvitationIdentity(this.em, async (em) => {
      const user = await em.findOne(
        User,
        { email: email.trim().toLowerCase() },
        { fields: ["id"], filters: false },
      );
      return user ? String(user.id) : null;
    });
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
      !getCurrentApiKey();
    if (!recipientSession && !can("read", WorkspaceInvitation)) {
      throw new ForbiddenException("WorkspaceInvitation read access denied");
    }
    const invitation = await this.em.findOne(
      WorkspaceInvitation,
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
    const self = !getCurrentApiKey() && actor?.id === current.inviter.id;
    if (!self) {
      authorize("read", User);
    }
    const user = await this.em.findOne(
      User,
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
    const workspace = await this.em.findOne(
      Workspace,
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
    const current = await this.em.findOne(
      WorkspaceInvitation,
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
      !getCurrentApiKey()
    ) {
      return;
    }
    assertCurrentWorkspace(this.unwrapWorkspaceInvitationWorkspace(invitation));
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
    const invitation = await this.em.findOne(WorkspaceInvitation, {
      id,
      email: user.email.toLowerCase(),
    });
    return invitation;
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
    return await this.em.findOne(WorkspaceInvitation, {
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
    args: ConnectionArgsInterface<WorkspaceInvitation>,
  ): Promise<ConnectionResult<WorkspaceInvitation>> {
    assertCurrentWorkspace(workspace);
    const connection = await new ConnectionManager(
      this.em as SqlEntityManager,
    ).find<WorkspaceInvitation>(WorkspaceInvitationConnection, args, {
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
    args: ConnectionArgsInterface<WorkspaceInvitation>,
  ): Promise<ConnectionResult<WorkspaceInvitation>> {
    assertUserSession(user);
    const now = new Date();
    const connection = await new ConnectionManager(
      this.em as SqlEntityManager,
    ).find<WorkspaceInvitation>(WorkspaceInvitationConnection, args, {
      where: {
        email: user.email.toLowerCase(),
        expiresAt: { $gt: now },
        status: "pending",
      },
    });
    return connection;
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
    return await acceptWorkspaceInvitationRecord(
      this.em,
      this.authOptions,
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
    invitation = await this.resolveWorkspaceInvitationForAction(invitation);
    const workspace = this.unwrapWorkspaceInvitationWorkspace(invitation);
    assertCurrentWorkspace(workspace);
    authorize("write", invitation);
    if (invitation.status !== "pending") {
      throw new BadRequestException("Workspace invitation is not pending");
    }
    const updated = await this.em.nativeUpdate(
      WorkspaceInvitation,
      {
        id: invitation.id,
        status: "pending",
        workspace,
      },
      { status: "canceled" },
    );
    if (updated !== 1) {
      throw new BadRequestException("Workspace invitation is not pending");
    }
    invitation.status = "canceled";
    return invitation;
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
    return await runAuthQuery(this.em, async (em) => {
      assertUserSession(user);
      invitation = await this.resolveWorkspaceInvitationForAction(
        invitation,
        em,
      );
      if (invitation.email.toLowerCase() !== user.email.trim().toLowerCase()) {
        throw new ForbiddenException(
          "Workspace invitation belongs to another email address",
        );
      }
      if (invitation.status !== "pending") {
        throw new BadRequestException("Workspace invitation is not pending");
      }
      const updated = await em.nativeUpdate(
        WorkspaceInvitation,
        {
          email: user.email.trim().toLowerCase(),
          id: invitation.id,
          status: "pending",
        },
        { status: "rejected" },
      );
      if (updated !== 1) {
        throw new BadRequestException("Workspace invitation is not pending");
      }
      invitation.status = "rejected";
      return invitation;
    });
  }

  private async resolveWorkspaceInvitationForAction(
    invitation: WorkspaceInvitation | string,
    em: EntityManager = this.em,
  ): Promise<WorkspaceInvitation> {
    if (typeof invitation !== "string") {
      return invitation;
    }
    const entity = await em.findOne(
      WorkspaceInvitation,
      { id: invitation },
      { populate: ["workspace"], refresh: true },
    );
    if (!entity) {
      throw new NotFoundException("Workspace invitation not found");
    }
    return entity;
  }

  private unwrapWorkspaceInvitationWorkspace(
    invitation: WorkspaceInvitation,
  ): Workspace {
    return Reference.unwrapReference(invitation.workspace);
  }
}
