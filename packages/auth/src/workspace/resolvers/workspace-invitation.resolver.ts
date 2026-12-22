import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { NotFoundException } from "@nestjs/common";

import { AuthUser } from "../../core/decorators/auth-user.decorator.js";
import { User } from "../../core/entities/user.entity.js";
import { SelectedWorkspace } from "../decorators/selected-workspace.decorator.js";
import { WorkspaceInvitationAcceptPayload } from "../dtos/workspace-invitation-accept-payload.object.js";
import { WorkspaceInvitationCancelPayload } from "../dtos/workspace-invitation-cancel-payload.object.js";
import { WorkspaceInvitationCreateInput } from "../dtos/workspace-invitation-create.input.js";
import { WorkspaceInvitationCreatePayload } from "../dtos/workspace-invitation-create-payload.object.js";
import { WorkspaceInvitationRejectPayload } from "../dtos/workspace-invitation-reject-payload.object.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceInvitationService } from "../services/workspace-invitation.service.js";

/** GraphQL resolver for workspace invitations. */
@Resolver(() => WorkspaceInvitation)
export class WorkspaceInvitationResolver {
  /**
   * Creates the workspace invitation resolver.
   * @param workspaceInvitationService - Service for invitation queries and mutations.
   */
  constructor(
    /** WorkspaceInvitation domain service provided by the auth module. */
    readonly workspaceInvitationService: WorkspaceInvitationService,
  ) {}

  /**
   * Resolves the invitation's sender through the authorized service.
   * @param invitation - WorkspaceInvitation being inspected or changed.
   * @returns User who sent the invitation.
   */
  @ResolveField(() => User, {
    description: "The user who sent this workspace invitation.",
  })
  async inviter(@Parent() invitation: WorkspaceInvitation): Promise<User> {
    return await this.workspaceInvitationService.getWorkspaceInvitationInviter(
      invitation,
    );
  }

  /**
   * Resolves the invitation's workspace, including for recipients before joining.
   * @param invitation - WorkspaceInvitation being inspected or changed.
   * @returns Workspace associated with the invitation.
   */
  @ResolveField(() => Workspace, {
    description: "The workspace to which the recipient was invited.",
  })
  async workspace(
    @Parent() invitation: WorkspaceInvitation,
  ): Promise<Workspace> {
    return await this.workspaceInvitationService.getWorkspaceInvitationWorkspace(
      invitation,
    );
  }

  /**
   * Returns an invitation by ID.
   * @param id - Identifier of the record to access.
   * @returns Accessible invitation, or null if it does not exist.
   */
  @Query(() => WorkspaceInvitation, {
    nullable: true,
    description:
      "Finds a workspace invitation visible to the caller by ID, or returns null if not found.",
  })
  async workspaceInvitation(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace invitation to fetch.",
    })
    id: string,
  ): Promise<WorkspaceInvitation | null> {
    return await this.workspaceInvitationService.getWorkspaceInvitation(id);
  }

  /**
   * Creates an invitation for the current workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the created invitation.
   */
  @Mutation(() => WorkspaceInvitationCreatePayload, {
    description:
      "Creates and sends a new email invitation to join the selected workspace.",
  })
  async workspaceInvitationCreate(
    @SelectedWorkspace() workspace: Workspace,
    @AuthUser() user: User,
    @Args("input", {
      description: "Recipient email, initial roles, and optional expiration.",
    })
    input: WorkspaceInvitationCreateInput,
  ): Promise<WorkspaceInvitationCreatePayload> {
    const invitation =
      await this.workspaceInvitationService.createWorkspaceInvitation(
        workspace,
        user,
        input,
      );
    return { id: invitation.id };
  }

  /**
   * Accepts an invitation addressed to the current user.
   * @param id - Identifier of the record to access.
   * @param user - The user whose account is being accessed.
   * @returns Accepted invitation, membership, and workspace identifiers.
   */
  @Mutation(() => WorkspaceInvitationAcceptPayload, {
    description:
      "Accepts a pending workspace invitation addressed to the current user's email and creates their membership.",
  })
  async workspaceInvitationAccept(
    @Args("id", {
      type: () => ID,
      description: "ID of the pending workspace invitation to accept.",
    })
    id: string,
    @AuthUser() user: User,
  ): Promise<WorkspaceInvitationAcceptPayload> {
    const result =
      await this.workspaceInvitationService.acceptWorkspaceInvitation(user, id);
    if (!result) {
      throw new NotFoundException("Workspace invitation not found");
    }
    return {
      id: result.invitation.id,
      memberId: result.member.id,
      workspaceId: result.invitation.workspace.id,
    };
  }

  /**
   * Rejects an invitation addressed to the current user.
   * @param id - Identifier of the record to access.
   * @param user - The user whose account is being accessed.
   * @returns Identifier of the rejected invitation.
   */
  @Mutation(() => WorkspaceInvitationRejectPayload, {
    description:
      "Declines a pending workspace invitation addressed to the current user's email.",
  })
  async workspaceInvitationReject(
    @Args("id", {
      type: () => ID,
      description: "ID of the pending workspace invitation to reject.",
    })
    id: string,
    @AuthUser() user: User,
  ): Promise<WorkspaceInvitationRejectPayload> {
    const invitation =
      await this.workspaceInvitationService.rejectWorkspaceInvitation(user, id);
    return { id: invitation.id };
  }

  /**
   * Cancels an invitation in the current workspace.
   * @param id - Identifier of the record to access.
   * @returns Identifier of the canceled invitation.
   */
  @Mutation(() => WorkspaceInvitationCancelPayload, {
    description:
      "Revokes a pending workspace invitation in the selected workspace before it is accepted.",
  })
  async workspaceInvitationCancel(
    @Args("id", {
      type: () => ID,
      description: "ID of the pending workspace invitation to cancel.",
    })
    id: string,
  ): Promise<WorkspaceInvitationCancelPayload> {
    const invitation =
      await this.workspaceInvitationService.cancelWorkspaceInvitation(id);
    return { id: invitation.id };
  }
}
