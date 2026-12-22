import { Public } from "@nest-boot/common";
import {
  Args,
  ID,
  Info,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import { BadRequestException } from "@nestjs/common";
import type { GraphQLResolveInfo } from "graphql";

import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { User } from "../../core/entities/user.entity.js";
import { AuthWorkspaceMember } from "../decorators/auth-workspace-member.decorator.js";
import { SelectedWorkspace } from "../decorators/selected-workspace.decorator.js";
import { WorkspaceMemberAddInput } from "../dtos/workspace-member-add.input.js";
import { WorkspaceMemberAddPayload } from "../dtos/workspace-member-add-payload.object.js";
import { WorkspaceMemberPermissionsSetInput } from "../dtos/workspace-member-permissions-set.input.js";
import { WorkspaceMemberPermissionsSetPayload } from "../dtos/workspace-member-permissions-set-payload.object.js";
import { WorkspaceMemberRemovePayload } from "../dtos/workspace-member-remove-payload.object.js";
import { WorkspaceMemberRolesSetInput } from "../dtos/workspace-member-roles-set.input.js";
import { WorkspaceMemberRolesSetPayload } from "../dtos/workspace-member-roles-set-payload.object.js";
import { WorkspaceMemberUpdateInput } from "../dtos/workspace-member-update.input.js";
import { WorkspaceMemberUpdatePayload } from "../dtos/workspace-member-update-payload.object.js";
import { WorkspacePermissionOption } from "../dtos/workspace-permission-option.object.js";
import { WorkspaceRoleOption } from "../dtos/workspace-role-option.object.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import { WorkspacePermission } from "../enums/workspace-permission.enum.js";
import { WorkspaceMemberService } from "../services/workspace-member.service.js";

/** Workspace membership API. */
@Resolver(() => WorkspaceMember)
export class WorkspaceMemberResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param member - Identity or credential whose stored grants are being presented.
   * @param info - Field metadata from the current schema.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [WorkspacePermission], {
    description:
      "Additional explicit workspace permission overrides granted to this member.",
  })
  permissions(
    @Parent() member: WorkspaceMember,
    @Info() info: Pick<GraphQLResolveInfo, "returnType">,
  ): string[] {
    return filterPermissionValues(member.permissions, info.returnType);
  }

  /**
   * Creates this resolver.
   * @param workspaceMemberService - Workspace member and service-account operations.
   */
  constructor(readonly workspaceMemberService: WorkspaceMemberService) {}

  /**
   * Resolves the user associated with a workspace member.
   * @param member - The workspace membership to inspect or change.
   * @returns Matching user, or null if unavailable.
   */
  @ResolveField(() => User, {
    nullable: true,
    description:
      "The linked platform `User` account for `USER` memberships, or null for `SERVICE_ACCOUNT` members or when unreadable.",
  })
  async user(@Parent() member: WorkspaceMember): Promise<User | null> {
    return await this.workspaceMemberService.getWorkspaceMemberUser(member);
  }

  /**
   * Lists configured workspace roles with the current principal's grant availability.
   * @returns Workspace role choices and whether each may be granted.
   */
  @Query(() => [WorkspaceRoleOption], {
    description:
      "Lists configured workspace roles and whether the current caller can assign each role.",
  })
  workspaceRoles(): WorkspaceRoleOption[] {
    return this.workspaceMemberService.listRoles();
  }

  /**
   * Lists configured workspace permissions with the current principal's grant availability.
   * @returns Workspace permission choices and whether each may be granted.
   */
  @Query(() => [WorkspacePermissionOption], {
    description:
      "Lists configured workspace permissions and whether the current caller can grant each permission.",
  })
  workspacePermissions(): WorkspacePermissionOption[] {
    return this.workspaceMemberService.listPermissions();
  }

  /**
   * Returns the workspace member selected for the current request.
   * @param member - Authenticated member matching the selected workspace, or null.
   * @returns Current workspace member, or null when no member was resolved.
   */
  @Public()
  @Query(() => WorkspaceMember, {
    nullable: true,
    description:
      "Returns the `WorkspaceMember` representing the current caller in the selected workspace, or null if none is active.",
  })
  currentWorkspaceMember(
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ): WorkspaceMember | null {
    return member;
  }

  /**
   * Returns a workspace member by ID.
   * @param id - Workspace member ID.
   * @returns Matching workspace member, or null when not found.
   */
  @Query(() => WorkspaceMember, {
    nullable: true,
    description:
      "Finds a workspace member in the selected workspace by ID, or returns null if not found.",
  })
  async workspaceMember(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace member to fetch.",
    })
    id: string,
  ): Promise<WorkspaceMember | null> {
    return await this.workspaceMemberService.getWorkspaceMember(id);
  }

  /**
   * Adds an existing user to the workspace by email.
   * @param workspace - Current workspace.
   * @param input - Input for adding a member.
   * @returns Newly created member identifier.
   */
  @Mutation(() => WorkspaceMemberAddPayload, {
    description:
      "Directly adds an existing user (by email) or creates a service-account member in the selected workspace.",
  })
  async workspaceMemberAdd(
    @SelectedWorkspace() workspace: Workspace,
    @Args("input", {
      description:
        "Member type, user email or service-account name, and initial roles or permissions.",
    })
    input: WorkspaceMemberAddInput,
  ): Promise<WorkspaceMemberAddPayload> {
    if (input.type === WorkspaceMemberType.SERVICE_ACCOUNT) {
      if (!input.name || input.email != null) {
        throw new BadRequestException(
          "Service accounts require a name and cannot link a login email",
        );
      }
      const member =
        await this.workspaceMemberService.addWorkspaceServiceAccount(
          workspace,
          input.name,
          { roles: input.roles, permissions: input.permissions },
        );
      return { id: member.id };
    }
    if (!input.email) {
      throw new BadRequestException("User members require an email");
    }
    const member = await this.workspaceMemberService.addWorkspaceMemberByEmail(
      workspace,
      input.email,
      { roles: input.roles, permissions: input.permissions },
    );
    return { id: member.id };
  }

  /**
   * Updates workspace member details.
   * @param id - ID of the workspace member to update.
   * @param input - WorkspaceMember update input.
   * @returns Updated member identifier.
   */
  @Mutation(() => WorkspaceMemberUpdatePayload, {
    nullable: true,
    description:
      "Updates a workspace member's workspace-scoped display name, contact email, or active status.",
  })
  async workspaceMemberUpdate(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace member to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial workspace member fields to update.",
    })
    input: WorkspaceMemberUpdateInput,
  ): Promise<WorkspaceMemberUpdatePayload | null> {
    const member = await this.workspaceMemberService.updateWorkspaceMember(
      id,
      input,
    );
    return member ? { id: member.id } : null;
  }

  /**
   * Replaces roles assigned to a workspace member.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the member whose roles were replaced.
   */
  @Mutation(() => WorkspaceMemberRolesSetPayload, {
    description:
      "Replaces the workspace roles assigned to a member in the selected workspace.",
  })
  async workspaceMemberRolesSet(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace member whose roles will be replaced.",
    })
    id: string,
    @Args("input", {
      description: "Complete replacement list of workspace roles.",
    })
    input: WorkspaceMemberRolesSetInput,
  ): Promise<WorkspaceMemberRolesSetPayload> {
    const member = await this.workspaceMemberService.setWorkspaceMemberRoles(
      id,
      input.roles,
    );
    return { id: member.id };
  }

  /**
   * Replaces direct permissions assigned to a workspace member.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Identifier of the member whose permissions were replaced.
   */
  @Mutation(() => WorkspaceMemberPermissionsSetPayload, {
    description:
      "Replaces the explicit workspace permission overrides stored on a member.",
  })
  async workspaceMemberPermissionsSet(
    @Args("id", {
      type: () => ID,
      description:
        "ID of the workspace member whose explicit permissions will be replaced.",
    })
    id: string,
    @Args("input", {
      description: "Complete replacement list of workspace permissions.",
    })
    input: WorkspaceMemberPermissionsSetInput,
  ): Promise<WorkspaceMemberPermissionsSetPayload> {
    const member =
      await this.workspaceMemberService.setWorkspaceMemberPermissions(
        id,
        input.permissions,
      );
    return { id: member.id };
  }

  /**
   * Removes a workspace member.
   * @param id - ID of the workspace member to remove.
   * @returns Identifier of the removed workspace member.
   */
  @Mutation(() => WorkspaceMemberRemovePayload, {
    description:
      "Removes a member or deletes a service account from the selected workspace.",
  })
  async workspaceMemberRemove(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace member to remove.",
    })
    id: string,
  ): Promise<WorkspaceMemberRemovePayload> {
    const member = await this.workspaceMemberService.removeWorkspaceMember(id);
    return { id: member.id };
  }
}
