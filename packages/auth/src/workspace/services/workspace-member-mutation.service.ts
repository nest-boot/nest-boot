import { subject } from "@casl/ability";
import {
  EntityManager,
  LockMode,
  Reference,
  TransactionPropagation,
} from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertCurrentWorkspaceMember } from "../../core/utils/assert-current-workspace-member.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { normalizeAuthPermissions } from "../../core/utils/normalize-auth-permissions.util.js";
import { DEFAULT_WORKSPACE_ROLE } from "../constants/workspace.constants.js";
import type { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../enums/workspace-member-type.enum.js";
import type { AddWorkspaceMemberOptions } from "../interfaces/add-workspace-member-options.interface.js";
import type { UpdateWorkspaceMemberOptions } from "../interfaces/update-workspace-member-options.interface.js";
import { WorkspaceRepository } from "../repositories/workspace.repository.js";
import { WorkspaceInvitationRepository } from "../repositories/workspace-invitation.repository.js";
import { WorkspaceMemberRepository } from "../repositories/workspace-member.repository.js";
import { normalizeWorkspaceGrantedRoles } from "../utils/normalize-workspace-granted-roles.util.js";

interface MutateLockedWorkspaceMemberOptions {
  workspace: Workspace;
  member: WorkspaceMember;
  action: string;
  refresh?: boolean;
  mutate: (tx: EntityManager, lockedWorkspaceMember: WorkspaceMember) => void;
}

/** Internal collaborator handling transactional workspace member creation, updates, and removals. */
@Injectable()
export class WorkspaceMemberMutationService {
  /**
   * Creates a new WorkspaceMemberMutationService instance.
   * @param workspaceRepository - Locks the workspace while its child records are updated.
   * @param workspaceInvitationRepository - Repository for workspace invitation records.
   * @param workspaceMemberRepository - Repository for workspace member records.
   * @param em - Entity manager used for workspace persistence.
   * @param authOptions - Authentication module configuration.
   * @param authContextService - Internal authentication context coordinator.
   */
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly workspaceInvitationRepository: WorkspaceInvitationRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    private readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
    private readonly authContextService: AuthContextService,
  ) {}

  /**
   * Validates and persists a user workspace membership while canceling pending invitations.
   * @param workspace - Workspace that scopes this membership.
   * @param user - User being added to the workspace.
   * @param input - Requested roles and permissions for the membership.
   * @returns Created workspace membership.
   */
  async addWorkspaceMember(
    workspace: Workspace,
    user: User,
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
    const permissions = this.normalizePermissions(input.permissions ?? []);
    assertCanGrantPermissions(this.authOptions, "workspace", permissions);
    const defaultRole =
      this.authOptions.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE;
    const roles = normalizeWorkspaceGrantedRoles(
      this.authOptions,
      input.roles ?? [defaultRole],
    );

    return await this.em.transactional(
      async (tx) => {
        await this.workspaceRepository.lockForUpdate(workspace, tx);
        const existing = await this.workspaceMemberRepository
          .withManager(tx)
          .findOne({ user, workspace }, { filters: false });
        if (existing) {
          throw new ConflictException("User is already a member");
        }
        const member = this.workspaceMemberRepository.withManager(tx).create({
          name: user.name,
          email: user.email.trim().toLowerCase(),
          permissions,
          roles,
          status: "ACTIVE",
          user,
          workspace,
        });
        authorize("write", member);
        await tx.persist(member).flush();
        await this.workspaceInvitationRepository.withManager(tx).nativeUpdate(
          {
            email: user.email.trim().toLowerCase(),
            status: "pending",
            workspace,
          },
          { status: "canceled" },
        );
        return member;
      },
      { clear: true },
    );
  }

  /**
   * Validates and persists a workspace service account membership.
   * @param workspace - Workspace that scopes this service account.
   * @param name - Display name for the service account.
   * @param input - Requested roles and permissions for the service account.
   * @returns Created service account membership.
   */
  async addWorkspaceServiceAccount(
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
    const permissions = this.normalizePermissions(input.permissions ?? []);
    assertCanGrantPermissions(this.authOptions, "workspace", permissions);
    const defaultRole =
      this.authOptions.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE;
    const roles =
      input.roles?.length === 0
        ? []
        : normalizeWorkspaceGrantedRoles(
            this.authOptions,
            input.roles ?? [defaultRole],
          );

    return await this.em.transactional(
      async (tx) => {
        await this.workspaceRepository.lockForUpdate(workspace, tx);
        const member = this.workspaceMemberRepository.withManager(tx).create({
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

  /**
   * Updates workspace-visible member profile fields and active state.
   * @param member - Workspace membership or identifier to update.
   * @param input - Requested profile and active status changes.
   * @returns Updated workspace membership.
   */
  async updateWorkspaceMember(
    member: WorkspaceMember | string,
    input: UpdateWorkspaceMemberOptions,
  ): Promise<WorkspaceMember> {
    const resolved = await this.resolveWorkspaceMember(member);
    const workspace = this.unwrapWorkspace(resolved);
    assertCurrentWorkspace(workspace);
    authorize("write", resolved);
    if ("roles" in input || "permissions" in input) {
      throw new BadRequestException(
        "Use setWorkspaceMemberRoles or setWorkspaceMemberPermissions to update authorization fields",
      );
    }
    if (
      input.name !== undefined &&
      (typeof input.name !== "string" || !input.name.trim())
    ) {
      throw new BadRequestException("WorkspaceMember name must not be empty");
    }
    const normalizedEmail = input.email?.trim().toLowerCase() ?? null;
    const email =
      input.email === undefined
        ? undefined
        : normalizedEmail === ""
          ? null
          : normalizedEmail;
    const changes = {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    };
    const assertCanUpdateFields = (target: WorkspaceMember) => {
      for (const field of Object.keys(changes)) {
        authorize("write", target, field);
      }
    };
    assertCanUpdateFields(resolved);
    this.assertAuthorizationCanCommit(resolved);

    const updated = await this.mutateLockedMember({
      workspace,
      member: resolved,
      action: "write",
      refresh: true,
      mutate: (tx, lockedWorkspaceMember) => {
        assertCanUpdateFields(lockedWorkspaceMember);
        this.workspaceMemberRepository
          .withManager(tx)
          .assign(lockedWorkspaceMember, changes);
      },
    });
    this.syncCurrentMember(updated);
    return updated;
  }

  /**
   * Replaces a workspace member's roles within the caller's permission scope.
   * @param member - Workspace membership or identifier to update.
   * @param roleNames - Role names to validate.
   * @returns Workspace membership after its assigned roles are replaced.
   */
  async setWorkspaceMemberRoles(
    member: WorkspaceMember | string,
    roleNames: string | readonly string[],
  ): Promise<WorkspaceMember> {
    const resolved = await this.resolveWorkspaceMember(member);
    const workspace = this.unwrapWorkspace(resolved);
    assertCurrentWorkspace(workspace);
    authorize("set-roles", resolved);
    const roles = normalizeWorkspaceGrantedRoles(this.authOptions, roleNames);

    this.assertAuthorizationCanCommit(resolved);
    const updated = await this.mutateLockedMember({
      workspace,
      member: resolved,
      action: "set-roles",
      mutate: (_tx, lockedWorkspaceMember) => {
        lockedWorkspaceMember.roles = roles;
      },
    });
    this.syncCurrentMember(updated);
    return updated;
  }

  /**
   * Replaces direct permissions assigned to a workspace member.
   * @param member - Workspace membership or identifier to update.
   * @param permissions - Permission names to apply.
   * @returns Workspace membership after its direct permissions are replaced.
   */
  async setWorkspaceMemberPermissions(
    member: WorkspaceMember | string,
    permissions: readonly string[],
  ): Promise<WorkspaceMember> {
    const resolved = await this.resolveWorkspaceMember(member);
    const workspace = this.unwrapWorkspace(resolved);
    assertCurrentWorkspace(workspace);
    authorize("set-permissions", resolved);
    const normalizedPermissions = this.normalizePermissions(permissions);
    assertCanGrantPermissions(
      this.authOptions,
      "workspace",
      normalizedPermissions,
    );

    this.assertAuthorizationCanCommit(resolved);
    const updated = await this.mutateLockedMember({
      workspace,
      member: resolved,
      action: "set-permissions",
      refresh: true,
      mutate: (_tx, lockedWorkspaceMember) => {
        lockedWorkspaceMember.permissions = normalizedPermissions;
      },
    });
    this.syncCurrentMember(updated);
    return updated;
  }

  /**
   * Removes a member after checking write ability; self-removal uses leaveWorkspace.
   * @param member - Workspace membership or identifier to remove.
   * @returns Removed workspace membership.
   */
  async removeWorkspaceMember(
    member: WorkspaceMember | string,
  ): Promise<WorkspaceMember> {
    const resolved = await this.resolveWorkspaceMember(member);
    const workspace = this.unwrapWorkspace(resolved);
    assertCurrentWorkspace(workspace);
    authorize("write", resolved);
    if (this.isCurrentWorkspaceMember(resolved)) {
      throw new ForbiddenException("You are not allowed to remove yourself");
    }
    return await this.removeMemberRecord(
      workspace,
      resolved,
      (lockedWorkspaceMember) => {
        authorize("write", lockedWorkspaceMember);
      },
    );
  }

  /**
   * Lets the current member leave its workspace regardless of role.
   * @param member - Active workspace membership of the caller.
   * @returns Removed workspace membership.
   */
  async leaveWorkspace(member: WorkspaceMember): Promise<WorkspaceMember> {
    assertCurrentWorkspaceMember(member);
    const user = RequestContext.get(User);
    if (!user) {
      throw new ForbiddenException("A user identity is required");
    }
    assertUserSession(user);
    if (member.user?.id !== user.id) {
      throw new ForbiddenException("The membership belongs to another user");
    }
    const workspace = this.unwrapWorkspace(member);
    assertCurrentWorkspace(workspace);
    // Session context can only be restaged after the removal's top-level commit.
    if (this.em.isInTransaction()) {
      throw new BadRequestException(
        "Leave the workspace outside an active transaction",
      );
    }
    const removed = await this.removeMemberRecord(
      workspace,
      member,
      (lockedWorkspaceMember) => {
        assertCurrentWorkspaceMember(lockedWorkspaceMember);
      },
    );
    this.authContextService.clearMember();
    return removed;
  }

  private async resolveWorkspaceMember(
    member: WorkspaceMember | string,
  ): Promise<WorkspaceMember> {
    if (typeof member !== "string") {
      return member;
    }
    const entity = await this.workspaceMemberRepository.findOne(
      { id: member },
      { populate: ["workspace"], refresh: true },
    );
    if (!entity) {
      throw new NotFoundException("Workspace member not found");
    }
    return entity;
  }

  private async mutateLockedMember(
    options: MutateLockedWorkspaceMemberOptions,
  ): Promise<WorkspaceMember> {
    const { workspace, member, action, refresh, mutate } = options;
    return await this.em.transactional(
      async (tx) => {
        const lockOptions = refresh
          ? { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
          : { lockMode: LockMode.PESSIMISTIC_WRITE };
        const lockedWorkspaceMember = await this.workspaceMemberRepository
          .withManager(tx)
          .findOne({ id: member.id, workspace }, lockOptions);
        if (!lockedWorkspaceMember) {
          throw new NotFoundException("Workspace member not found");
        }
        authorize(action, lockedWorkspaceMember);
        mutate(tx, lockedWorkspaceMember);
        await tx.flush();
        return lockedWorkspaceMember;
      },
      { clear: true },
    );
  }

  private async removeMemberRecord(
    workspace: Workspace,
    member: WorkspaceMember,
    assertAccess: (member: WorkspaceMember) => void,
  ): Promise<WorkspaceMember> {
    return await this.em.transactional(
      async (tx) => {
        const lockedWorkspaceMember = await this.workspaceMemberRepository
          .withManager(tx)
          .findOne(
            { id: member.id, workspace },
            { lockMode: LockMode.PESSIMISTIC_WRITE },
          );
        if (!lockedWorkspaceMember) {
          throw new NotFoundException("Workspace member not found");
        }
        assertAccess(lockedWorkspaceMember);

        await tx.remove(lockedWorkspaceMember).flush();
        return lockedWorkspaceMember;
      },
      { clear: true },
    );
  }

  private normalizePermissions(permissions: readonly string[]): string[] {
    const { permissions: availablePermissions } = resolveAuthCatalog(
      this.authOptions,
      "workspace",
    );
    return normalizeAuthPermissions(
      permissions,
      availablePermissions,
      "Workspace member",
    );
  }

  private unwrapWorkspace(member: WorkspaceMember): Workspace {
    return Reference.unwrapReference(member.workspace);
  }

  private isCurrentWorkspaceMember(member: WorkspaceMember): boolean {
    const current = RequestContext.isActive()
      ? RequestContext.get(WorkspaceMember)
      : null;
    return !!current && current.id === member.id;
  }

  private syncCurrentMember(member: WorkspaceMember): void {
    if (!this.isCurrentWorkspaceMember(member)) {
      return;
    }
    if (member.status !== "ACTIVE") {
      this.authContextService.clearMember();
    } else {
      this.authContextService.update({ member });
    }
  }

  private assertAuthorizationCanCommit(member: WorkspaceMember): void {
    if (this.isCurrentWorkspaceMember(member) && this.em.isInTransaction()) {
      throw new BadRequestException(
        "Change your own membership outside an active transaction",
      );
    }
  }
}
