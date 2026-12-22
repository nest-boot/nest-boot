import { Public } from "@nest-boot/common";
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import {
  type ConnectionArgsInterface,
  Count,
  type CountArgsInterface,
} from "@nest-boot/graphql-connection";
import { BadRequestException } from "@nestjs/common";

import { AuthUser } from "../../core/decorators/auth-user.decorator.js";
import { User } from "../../core/entities/user.entity.js";
import { AuthWorkspace } from "../decorators/auth-workspace.decorator.js";
import { AuthWorkspaceMember } from "../decorators/auth-workspace-member.decorator.js";
import { SelectedWorkspace } from "../decorators/selected-workspace.decorator.js";
import { WorkspaceConnection } from "../dtos/workspace.connection.js";
import { WorkspaceConnectionArgs } from "../dtos/workspace-connection.args.js";
import { WorkspaceCountArgs } from "../dtos/workspace-count.args.js";
import { WorkspaceCreateInput } from "../dtos/workspace-create.input.js";
import { WorkspaceCreatePayload } from "../dtos/workspace-create-payload.object.js";
import { WorkspaceDeletePayload } from "../dtos/workspace-delete-payload.object.js";
import { WorkspaceInvitationConnection } from "../dtos/workspace-invitation.connection.js";
import { WorkspaceInvitationConnectionArgs } from "../dtos/workspace-invitation-connection.args.js";
import { WorkspaceLeavePayload } from "../dtos/workspace-leave-payload.object.js";
import { WorkspaceMemberConnection } from "../dtos/workspace-member.connection.js";
import { WorkspaceMemberConnectionArgs } from "../dtos/workspace-member-connection.args.js";
import { WorkspaceMemberCountArgs } from "../dtos/workspace-member-count.args.js";
import { WorkspaceUpdateInput } from "../dtos/workspace-update.input.js";
import { WorkspaceUpdatePayload } from "../dtos/workspace-update-payload.object.js";
import { Workspace } from "../entities/workspace.entity.js";
import type { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceService } from "../services/workspace.service.js";
import { WorkspaceInvitationService } from "../services/workspace-invitation.service.js";
import { WorkspaceMemberService } from "../services/workspace-member.service.js";

/** Workspace and membership API. */
@Resolver(() => Workspace)
export class WorkspaceResolver {
  /**
   * Creates this resolver.
   * @param workspaceService - Workspace lifecycle.
   * @param workspaceMemberService - Workspace memberships.
   * @param workspaceInvitationService - Workspace invitations.
   */
  constructor(
    readonly workspaceService: WorkspaceService,
    readonly workspaceMemberService: WorkspaceMemberService,
    readonly workspaceInvitationService: WorkspaceInvitationService,
  ) {}

  /**
   * Paginates members of the parent workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated members visible in the workspace.
   */
  @ResolveField(() => WorkspaceMemberConnection, {
    description:
      "Members (users and service accounts) belonging to this workspace.",
  })
  async members(
    @Parent() workspace: Workspace,
    @Args({ type: () => WorkspaceMemberConnectionArgs })
    args: ConnectionArgsInterface<WorkspaceMember>,
  ) {
    return await this.workspaceMemberService.getWorkspaceMemberConnectionByWorkspace(
      workspace,
      args,
    );
  }

  /**
   * Counts members of the parent workspace using the list's scope.
   * @param workspace - The parent workspace.
   * @param args - The search and filter arguments.
   * @returns The bounded workspace member count.
   */
  @ResolveField(() => Count, {
    description:
      "Bounded count of members in this workspace matching the supplied filter criteria.",
  })
  async membersCount(
    @Parent() workspace: Workspace,
    @Args({ type: () => WorkspaceMemberCountArgs })
    args: CountArgsInterface<WorkspaceMember>,
  ): Promise<Count> {
    return await this.workspaceMemberService.getWorkspaceMemberCount(
      workspace,
      args,
    );
  }

  /**
   * Paginates workspace invitations with authorization and querying handled by the service.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated invitations visible to the current principal.
   */
  @ResolveField(() => WorkspaceInvitationConnection, {
    description:
      "Email invitations issued for this workspace and visible to the current caller.",
  })
  async invitations(
    @Parent() workspace: Workspace,
    @Args({ type: () => WorkspaceInvitationConnectionArgs })
    args: ConnectionArgsInterface<WorkspaceInvitation>,
  ) {
    return await this.workspaceInvitationService.getWorkspaceInvitationConnectionByWorkspace(
      workspace,
      args,
    );
  }

  /**
   * Lists workspaces through the explicit platform administration boundary.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of workspaces authorized for platform access.
   */
  @Query(() => WorkspaceConnection, {
    description:
      "Lists all workspaces across the platform. Requires platform `workspace:read-any` permission.",
  })
  workspaces(
    @Args({ type: () => WorkspaceConnectionArgs })
    args: ConnectionArgsInterface<Workspace>,
  ) {
    return this.workspaceService.getPlatformWorkspaceConnection(args);
  }

  /**
   * Counts workspaces visible to platform administrators.
   * @param args - The search and filter arguments.
   * @returns The bounded workspace count.
   */
  @Query(() => Count, {
    description:
      "Counts workspaces across the platform matching the supplied filters. Requires platform `workspace:read-any` permission.",
  })
  async workspacesCount(
    @Args({ type: () => WorkspaceCountArgs })
    args: CountArgsInterface<Workspace>,
  ): Promise<Count> {
    return await this.workspaceService.getPlatformWorkspaceCount(args);
  }

  /**
   * Reads any workspace only with a platform read permission.
   * @param id - Identifier of the target record.
   * @returns Authorized workspace, or null when it is unavailable.
   */
  @Query(() => Workspace, {
    nullable: true,
    description:
      "Finds any workspace across the platform by ID, or returns null if not found. Requires platform `workspace:read-any` permission.",
  })
  platformWorkspace(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace to fetch.",
    })
    id: string,
  ) {
    return this.workspaceService.getPlatformWorkspace(id);
  }

  /**
   * Updates any workspace only with the platform write permission.
   * @param id - Identifier of the target record.
   * @param input - Workspace fields to update.
   * @returns Persisted workspace after the platform-authorized change.
   */
  @Mutation(() => Workspace, {
    description:
      "Administratively updates any workspace across the platform by ID. Requires platform `workspace:update-any` permission.",
  })
  platformWorkspaceUpdate(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace to update.",
    })
    id: string,
    @Args("input", {
      description: "Workspace fields to update. Omitted fields stay unchanged.",
    })
    input: WorkspaceUpdateInput,
  ) {
    return this.workspaceService.updatePlatformWorkspace(id, input);
  }

  /**
   * Deletes any workspace only with the platform delete permission.
   * @param id - Identifier of the target record.
   * @returns Metadata of the deleted workspace.
   */
  @Mutation(() => Workspace, {
    description:
      "Administratively deletes any workspace across the platform by ID. Requires platform `workspace:delete-any` permission.",
  })
  platformWorkspaceDelete(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace to permanently delete.",
    })
    id: string,
  ) {
    return this.workspaceService.deletePlatformWorkspace(id);
  }

  /**
   * Returns the workspace selected for the current request.
   * @param workspace - Selected target, independent of authentication or membership.
   * @returns Current workspace, or null when none is selected.
   */
  @Public()
  @Query(() => Workspace, {
    nullable: true,
    description:
      "Returns the workspace targeted by the current request header or subdomain, regardless of caller membership, or null if none is selected.",
  })
  selectedWorkspace(
    @SelectedWorkspace() workspace: Workspace | null,
  ): Workspace | null {
    return workspace;
  }

  /**
   * Returns the authenticated workspace scope for this request.
   * @param workspace - Selected workspace backed by effective membership or system grants.
   * @returns Authenticated workspace, or null when selection has no private scope.
   */
  @Public()
  @Query(() => Workspace, {
    nullable: true,
    description:
      "Returns the selected workspace when the current caller has authenticated access to it, or null otherwise.",
  })
  currentWorkspace(
    @AuthWorkspace() workspace: Workspace | null,
  ): Workspace | null {
    return workspace;
  }

  /**
   * Returns a workspace by ID or URL slug.
   * @param id - Workspace identifier.
   * @param slug - Workspace URL slug.
   * @param user - The user whose account is being accessed.
   * @returns Matching workspace, or null when not found.
   */
  @Query(() => Workspace, {
    nullable: true,
    description:
      "Finds a workspace accessible to the current user by either `id` or `slug` (provide exactly one), or returns null if not found.",
  })
  async workspace(
    @Args("id", {
      type: () => ID,
      nullable: true,
      description:
        "ID of the workspace to fetch. Mutually exclusive with `slug`.",
    })
    id: string | null,
    @Args("slug", {
      type: () => String,
      nullable: true,
      description:
        "URL slug of the workspace to fetch. Mutually exclusive with `id`.",
    })
    slug: string | null,
    @AuthUser() user: User,
  ): Promise<Workspace | null> {
    if (id != null && slug == null) {
      return await this.workspaceService.getUserWorkspace(id, user);
    }
    if (slug != null && id == null) {
      return await this.workspaceService.getUserWorkspaceBySlug(slug, user);
    }
    throw new BadRequestException("Provide exactly one of id or slug");
  }

  /**
   * Checks whether a workspace already uses a slug.
   * @param slug - Requested workspace slug.
   * @param user - Authenticated user making the request.
   * @returns Whether a workspace already uses the slug.
   */
  @Query(() => Boolean, {
    cost: 1,
    description:
      "Checks whether a URL slug is already claimed by an existing workspace.",
  })
  async workspaceExists(
    @Args("slug", {
      type: () => String,
      description: "Candidate workspace URL slug to check.",
    })
    slug: string,
    @AuthUser() user: User,
  ): Promise<boolean> {
    return await this.workspaceService.slugExists(slug, user);
  }

  /**
   * Creates a workspace for the current user.
   * @param user - Currently authenticated user.
   * @param input - Workspace creation input.
   * @returns Created workspace identifier; subsequent requests must explicitly select it.
   */
  @Mutation(() => WorkspaceCreatePayload, {
    description:
      "Creates a new workspace with the current authenticated user as its initial owner.",
  })
  async workspaceCreate(
    @AuthUser() user: User,
    @Args("input", {
      description: "Workspace name and optional slug, language and time zone.",
    })
    input: WorkspaceCreateInput,
  ): Promise<WorkspaceCreatePayload> {
    const workspace = await this.workspaceService.createWorkspace(user, input);
    return { id: workspace.id };
  }

  /**
   * Updates the current workspace.
   * @param id - Current workspace identifier.
   * @param input - Workspace update input.
   * @returns Updated workspace identifier.
   */
  @Mutation(() => WorkspaceUpdatePayload, {
    description:
      "Updates the name, slug, language or time zone of the selected workspace.",
  })
  async workspaceUpdate(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace to update.",
    })
    id: string,
    @Args("input", {
      description: "Workspace fields to update. Omitted fields stay unchanged.",
    })
    input: WorkspaceUpdateInput,
  ): Promise<WorkspaceUpdatePayload> {
    const workspace = await this.workspaceService.updateWorkspace(id, input);
    return { id: workspace.id };
  }

  /**
   * Permanently deletes the current workspace.
   * @param id - Current workspace identifier.
   * @returns Identifier of the permanently deleted workspace.
   */
  @Mutation(() => WorkspaceDeletePayload, {
    description:
      "Permanently deletes the selected workspace and all of its tenant resources.",
  })
  async workspaceDelete(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace to delete.",
    })
    id: string,
  ): Promise<WorkspaceDeletePayload> {
    const workspace = await this.workspaceService.deleteWorkspace(id);
    return { id: workspace.id };
  }

  /**
   * Leaves the workspace and returns the removed member's ID.
   * @param member - The workspace membership to inspect or change.
   * @returns Identifier of the removed membership.
   */
  @Mutation(() => WorkspaceLeavePayload, {
    description:
      "Removes the current user's membership from the selected workspace.",
  })
  async workspaceLeave(
    @AuthWorkspaceMember() member: WorkspaceMember,
  ): Promise<WorkspaceLeavePayload> {
    const removed = await this.workspaceMemberService.leaveWorkspace(member);
    return { memberId: removed.id };
  }
}
