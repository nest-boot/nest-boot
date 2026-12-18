import { subject } from "@casl/ability";
import { EntityManager, type FilterObject, Reference } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import {
  type ConnectionArgsInterface,
  ConnectionManager,
  type ConnectionResult,
  type Count,
  type CountArgsInterface,
} from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { can } from "../../common/utils/can.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { getCountAuthorization } from "../../common/utils/get-count-authorization.util.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { resolveRolePermissions } from "../../common/utils/resolve-role-permissions.util.js";
import { resolveWorkspaceMemberPermissions } from "../../common/utils/resolve-workspace-member-permissions.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { UserRepository } from "../../core/repositories/user.repository.js";
import type { AuthModuleRoles } from "../../core/types/auth-module-roles.type.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { listAuthPermissions } from "../../core/utils/list-auth-permissions.util.js";
import { WorkspaceMemberConnection } from "../dtos/workspace-member.connection.js";
import type { WorkspacePermissionOption } from "../dtos/workspace-permission-option.object.js";
import type { WorkspaceRoleOption } from "../dtos/workspace-role-option.object.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceInvitation } from "../entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import type { AddWorkspaceMemberOptions } from "../interfaces/add-workspace-member-options.interface.js";
import type { UpdateWorkspaceMemberOptions } from "../interfaces/update-workspace-member-options.interface.js";
import type { WorkspaceHasPermissionsOptions } from "../interfaces/workspace-has-permissions-options.interface.js";
import { WorkspaceMemberRepository } from "../repositories/workspace-member.repository.js";
import { getCurrentWorkspaceMember } from "../utils/get-current-workspace-member.util.js";
import { WorkspaceMemberMutationService } from "./workspace-member-mutation.service.js";

/** Workspace membership queries, profile management, and authorization. */
@Injectable()
export class WorkspaceMemberService {
  /**
   * Creates a workspace member domain service.
   * @param userRepository - Repository for user records.
   * @param workspaceMemberRepository - Repository for workspace member records.
   * @param em - Entity manager used for persistence.
   * @param authOptions - Authentication module configuration.
   * @param workspaceMemberMutationService - Internal collaborator for membership mutations.
   */
  constructor(
    private readonly userRepository: UserRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    protected readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
    private readonly workspaceMemberMutationService: WorkspaceMemberMutationService,
  ) {}

  /**
   * Returns the current member after membership and instance read checks.
   * @returns Active member in the selected workspace, or null if unavailable.
   */
  getCurrentWorkspaceMember(): WorkspaceMember | null {
    const member = getCurrentWorkspaceMember();
    if (member) {
      authorize("read", member);
    }
    return member;
  }

  /**
   * Authorizes member pagination and scopes it to the selected workspace.
   * @param workspace - The workspace that scopes this operation.
   * @returns Filter restricted to the workspace and readable member types.
   */
  @PreAuthorize("read", WorkspaceMember)
  getWorkspaceMemberListFilter(
    workspace: Workspace,
  ): FilterObject<WorkspaceMember> {
    assertCurrentWorkspace(workspace);
    const types = Object.values(WorkspaceMemberType).filter((type) =>
      can(
        "read",
        subject("WorkspaceMember", { workspaceId: workspace.id, type }),
      ),
    );
    return types.length === Object.values(WorkspaceMemberType).length
      ? { workspace }
      : { workspace, type: { $in: types } };
  }

  /**
   * Paginates members within the selected workspace and its RLS scope.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated members visible to the current principal.
   */
  async getWorkspaceMemberConnectionByWorkspace(
    workspace: Workspace,
    args: ConnectionArgsInterface<WorkspaceMember>,
  ): Promise<ConnectionResult<WorkspaceMember>> {
    const where = this.getWorkspaceMemberListFilter(workspace);
    const connection = await new ConnectionManager(
      this.em as SqlEntityManager,
    ).find<WorkspaceMember>(WorkspaceMemberConnection, args, {
      where,
    });
    for (const { node } of connection.edges) {
      authorize("read", node);
    }
    return connection;
  }

  /**
   * Counts members within the selected workspace.
   * @param workspace - The workspace that scopes the count.
   * @param args - The search and filter arguments.
   * @returns The bounded count of matching members.
   */
  async getWorkspaceMemberCount(
    workspace: Workspace,
    args: CountArgsInterface<WorkspaceMember>,
  ): Promise<Count> {
    const where = this.getWorkspaceMemberListFilter(workspace);
    const assertMatch = getCountAuthorization("read", WorkspaceMember);
    return await new ConnectionManager(this.em as SqlEntityManager).count(
      WorkspaceMemberConnection,
      args,
      { where, assertMatch },
    );
  }

  /**
   * Finds the active membership linking a user and workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param user - The user whose account is being accessed.
   * @returns Matching membership, or null if the user is not a member.
   */
  async getWorkspaceMemberByUser(
    workspace: Workspace,
    user: User,
  ): Promise<WorkspaceMember | null> {
    assertUserSession(user);
    return await this.workspaceMemberRepository.findOne({
      status: "ACTIVE",
      user,
      workspace,
    });
  }

  /**
   * Finds a member by identifier within the request's selected workspace.
   * @param id - Identifier of the record to access.
   * @returns Authorized membership in the selected workspace.
   */
  @PostAuthorize("read")
  async getWorkspaceMember(id: string): Promise<WorkspaceMember | null> {
    const workspace = RequestContext.isActive()
      ? RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)
      : undefined;
    if (!workspace) {
      throw new ForbiddenException("A workspace must be selected");
    }
    const where = this.getWorkspaceMemberListFilter(workspace);
    return await this.workspaceMemberRepository.findOne({ ...where, id });
  }

  /**
   * Resolves a member's user with workspace authorization and request RLS.
   * @param member - The workspace membership to inspect or change.
   * @returns User associated with the membership, or null for a service account.
   */
  async getWorkspaceMemberUser(member: WorkspaceMember): Promise<User | null> {
    if (member.type === "SERVICE_ACCOUNT") {
      return null;
    }
    const workspace = Reference.unwrapReference(member.workspace);
    const actor = RequestContext.isActive() ? RequestContext.get(User) : null;
    const actorId = actor?.id;
    const ownWorkspaceMember =
      !getCurrentAccessCredential() &&
      actorId !== undefined &&
      member.user?.id === actorId;
    if (!ownWorkspaceMember) {
      assertCurrentWorkspace(workspace);
      authorize("read", User);
    }
    const current = await this.workspaceMemberRepository.findOne(
      {
        id: member.id,
        workspace,
        ...(ownWorkspaceMember ? { user: actorId } : {}),
      },
      { refresh: true },
    );
    if (!current?.user?.id) {
      return null;
    }
    const user = await this.userRepository.findOne(
      { id: current.user.id },
      { refresh: true },
    );
    if (user && !ownWorkspaceMember) {
      authorize("read", user);
    }
    return user;
  }

  /**
   * Adds an existing user to a workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @returns Created workspace membership.
   */
  async addWorkspaceMember(
    workspace: Workspace,
    user: User,
    input: AddWorkspaceMemberOptions = {},
  ): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.addWorkspaceMember(
      workspace,
      user,
      input,
    );
  }

  /**
   * Adds a service account without creating a login user.
   * @param workspace - The workspace that scopes this operation.
   * @param name - Name used to identify the resource.
   * @param input - Requested field values for the operation.
   * @returns Created service account membership.
   */
  async addWorkspaceServiceAccount(
    workspace: Workspace,
    name: string,
    input: AddWorkspaceMemberOptions = {},
  ): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.addWorkspaceServiceAccount(
      workspace,
      name,
      input,
    );
  }

  /**
   * Adds an existing user to a workspace by normalized email address.
   * @param workspace - The workspace that scopes this operation.
   * @param email - Email address used to identify the user.
   * @param input - Requested field values for the operation.
   * @returns WorkspaceMembership created for the user with the supplied email.
   */
  async addWorkspaceMemberByEmail(
    workspace: Workspace,
    email: string,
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
    const user = await this.getUserForWorkspaceMembership(workspace, email);

    return await this.addWorkspaceMember(workspace, user, input);
  }

  /**
   * Looks up a user for explicitly authorized membership creation.
   * Infrastructure isolates this lookup; membership writes retain request RLS.
   * @param workspace - The workspace that scopes this operation.
   * @param email - Email address used to identify the user.
   * @returns User resolved for membership creation.
   * @internal
   */
  async getUserForWorkspaceMembership(
    workspace: Workspace,
    email: string,
  ): Promise<User> {
    assertCurrentWorkspace(workspace);
    authorize(
      "write",
      subject("WorkspaceMember", {
        workspaceId: workspace.id,
        type: WorkspaceMemberType.USER,
      }),
    );
    return await runAuthQuery(this.em, async () => {
      const user = await this.userRepository.findOne(
        { email: email.trim().toLowerCase() },
        { filters: false },
      );
      if (!user) {
        throw new NotFoundException("User not found");
      }
      return user;
    });
  }

  /**
   * Updates workspace-visible member profile fields and active state.
   * @param member - The workspace membership to inspect or change.
   * @param input - Requested field values for the operation.
   * @returns WorkspaceMembership after the requested profile changes.
   */
  @PreAuthorize("write", WorkspaceMember)
  async updateWorkspaceMember(
    member: WorkspaceMember | string,
    input: UpdateWorkspaceMemberOptions,
  ): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.updateWorkspaceMember(
      member,
      input,
    );
  }

  /**
   * Replaces a workspace member's roles within the caller's permission scope.
   * @param member - The workspace membership to inspect or change.
   * @param roleNames - Role names to validate.
   * @returns WorkspaceMembership after its assigned roles are replaced.
   */
  @PreAuthorize("set-roles", WorkspaceMember)
  async setWorkspaceMemberRoles(
    member: WorkspaceMember | string,
    roleNames: string | readonly string[],
  ): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.setWorkspaceMemberRoles(
      member,
      roleNames,
    );
  }

  /**
   * Replaces direct permissions assigned to a workspace member.
   * @param member - The workspace membership to inspect or change.
   * @param permissions - Permission names to apply.
   * @returns WorkspaceMembership after its direct permissions are replaced.
   */
  @PreAuthorize("set-permissions", WorkspaceMember)
  async setWorkspaceMemberPermissions(
    member: WorkspaceMember | string,
    permissions: readonly string[],
  ): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.setWorkspaceMemberPermissions(
      member,
      permissions,
    );
  }

  /**
   * Removes a member after checking write ability; self-removal uses leaveWorkspace.
   * @param member - The workspace membership to inspect or change.
   * @returns Removed membership.
   */
  @PreAuthorize("write", WorkspaceMember)
  async removeWorkspaceMember(
    member: WorkspaceMember | string,
  ): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.removeWorkspaceMember(
      member,
    );
  }

  /**
   * Lets the current member leave its workspace regardless of role.
   * @param member - The workspace membership to inspect or change.
   * @returns WorkspaceMembership removed from the current user's workspace.
   */
  async leaveWorkspace(member: WorkspaceMember): Promise<WorkspaceMember> {
    return await this.workspaceMemberMutationService.leaveWorkspace(member);
  }

  /**
   * Checks flattened `subject:action` values against member permissions.
   * @param member - The workspace membership to inspect or change.
   * @param input - Requested field values for the operation.
   * @returns Whether every requested permission is effective for the principal.
   */
  hasPermissions(
    member: WorkspaceMember,
    input: WorkspaceHasPermissionsOptions,
  ): boolean {
    const permissions = new Set(
      this.getEffectiveWorkspaceMemberPermissions(member),
    );
    return Object.entries(input.permissions).every(([subject, actions]) =>
      actions.every((action) => permissions.has(`${subject}:${action}`)),
    );
  }

  /**
   * Lists all roles with grant availability; mutations still authorize their targets.
   * @returns Role choices and whether each is within the caller's grant ceiling.
   */
  @PreAuthorize(
    ({ ability }) =>
      ability.can("read", WorkspaceMember) ||
      ability.can("write", WorkspaceInvitation) ||
      ability.can("set-roles", WorkspaceMember),
  )
  listRoles(): WorkspaceRoleOption[] {
    const canAssign =
      can("write", WorkspaceInvitation) || can("set-roles", WorkspaceMember);
    return Object.keys(this.roles).map((role) => ({
      role,
      grantable:
        canAssign &&
        canGrantPermissions(
          this.authOptions,
          "workspace",
          resolveRolePermissions(this.authOptions, "workspace", [role]),
        ),
    }));
  }

  /**
   * Lists all direct-permission options without authorizing a particular member.
   * @returns Permission choices and whether each is within the caller's grant ceiling.
   */
  @PreAuthorize(
    ({ ability }) =>
      ability.can("read", WorkspaceMember) ||
      ability.can("set-permissions", WorkspaceMember),
  )
  listPermissions(): WorkspacePermissionOption[] {
    const canAssign = can("set-permissions", WorkspaceMember);
    return listAuthPermissions(this.permissions).map((permission) => ({
      permission,
      grantable:
        canAssign &&
        canGrantPermissions(this.authOptions, "workspace", [permission]),
    }));
  }

  /**
   * Resolves permissions inherited from roles plus direct member permissions.
   * @param member - The workspace membership to inspect or change.
   * @returns Union of the member's role permissions and direct permissions.
   */
  getEffectiveWorkspaceMemberPermissions(member: WorkspaceMember): string[] {
    return resolveWorkspaceMemberPermissions(this.authOptions, member);
  }

  /**
   * @param role - Stored or proposed workspace role.
   * @returns Whether this application defines the role.
   */
  isRoleDefined(role: string): boolean {
    return Object.hasOwn(this.roles, role);
  }

  private get roles(): AuthModuleRoles {
    return resolveAuthCatalog(this.authOptions, "workspace").roles;
  }

  private get permissions(): readonly string[] {
    return resolveAuthCatalog(this.authOptions, "workspace").permissions;
  }
}
