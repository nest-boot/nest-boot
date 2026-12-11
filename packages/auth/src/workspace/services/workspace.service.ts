import {
  EntityManager,
  type FilterQuery,
  LockMode,
  UniqueConstraintViolationException,
} from "@mikro-orm/core";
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
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { getCurrentApiKey } from "../../api-key/utils/get-current-api-key.util.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { urlIdentifierSchema } from "../../common/constants/url-identifier.constants.js";
import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { regionalPreferencesSchema } from "../../common/schemas/regional-preferences.schema.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { generateUrlIdentifier } from "../../common/utils/generate-url-identifier.util.js";
import { getCountAuthorization } from "../../common/utils/get-count-authorization.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { DEFAULT_WORKSPACE_CREATOR_ROLE } from "../constants/workspace.constants.js";
import { WorkspaceConnection } from "../dtos/workspace.connection.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { CreateWorkspaceOptions } from "../interfaces/create-workspace-options.interface.js";
import type { UpdateWorkspaceOptions } from "../interfaces/update-workspace-options.interface.js";
import { WorkspaceRepository } from "../repositories/workspace.repository.js";
import { WorkspaceMemberRepository } from "../repositories/workspace-member.repository.js";
import { getCurrentWorkspaceMember } from "../utils/get-current-workspace-member.util.js";
import { lockWorkspace } from "../utils/lock-workspace.util.js";

/** Workspace queries and lifecycle operations. */
@Injectable()
export class WorkspaceService {
  /**
   * Creates a workspace domain service.
   * @param workspaceRepository - Repository for workspace records.
   * @param workspaceMemberRepository - Repository for workspace member records.
   * @param em - Entity manager used for persistence.
   * @param authOptions - Authentication module configuration.
   * @param authContextService - Internal authentication context coordinator.
   */
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    protected readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
    private readonly authContextService: AuthContextService,
  ) {}

  /**
   * Lists every workspace after an explicit platform read grant.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of workspaces authorized for platform access.
   */
  @PreAuthorize("read-any", Workspace)
  async getPlatformWorkspaceConnection(
    args: ConnectionArgsInterface<Workspace>,
  ): Promise<ConnectionResult<Workspace>> {
    return await runAuthQuery(this.em, async (em) => {
      const page = await new ConnectionManager(em as SqlEntityManager).find(
        WorkspaceConnection,
        args,
        { where: {} },
      );
      for (const { node } of page.edges) {
        authorize("read-any", node);
      }
      return page;
    });
  }

  /**
   * Counts workspaces through the platform administration boundary.
   * @param args - The search and filter arguments.
   * @returns The bounded count of matching workspaces.
   */
  async getPlatformWorkspaceCount(
    args: CountArgsInterface<Workspace>,
  ): Promise<Count> {
    const assertMatch = getCountAuthorization("read-any", Workspace);
    return await runAuthQuery(this.em, (em) =>
      new ConnectionManager(em as SqlEntityManager).count(
        WorkspaceConnection,
        args,
        { where: {}, assertMatch },
      ),
    );
  }

  /**
   * Reads a workspace without requiring a membership or selected workspace.
   * @param id - Identifier of the target record.
   * @returns Authorized workspace, or null when it is unavailable.
   */
  @PreAuthorize("read-any", Workspace)
  @PostAuthorize("read-any")
  async getPlatformWorkspace(id: string): Promise<Workspace | null> {
    return await runAuthQuery(
      this.em,
      async (em) =>
        await this.workspaceRepository.withManager(em).findOne({ id }),
    );
  }

  /**
   * Updates a named workspace through the separate platform permission boundary.
   * @param id - Identifier of the target record.
   * @param input - Requested metadata and permission changes.
   * @returns Persisted workspace after the platform-authorized change.
   */
  @PreAuthorize("update-any", Workspace)
  async updatePlatformWorkspace(
    id: string,
    input: UpdateWorkspaceOptions,
  ): Promise<Workspace> {
    input = this.normalizeWorkspaceChanges(input);
    this.assertCurrentWorkspaceCanChange(id);
    const workspace = await runAuthQuery(this.em, (em) =>
      em.transactional(
        async (tx) => {
          const workspace = await this.workspaceRepository
            .withManager(tx)
            .findOne({ id }, { lockMode: LockMode.PESSIMISTIC_WRITE });
          if (!workspace) {
            throw new NotFoundException("Workspace not found");
          }
          authorize("update-any", workspace);
          // Conditional field rules must see the original record as well.
          for (const [field, value] of Object.entries(input)) {
            if (value !== undefined) {
              authorize("update-any", workspace, field);
            }
          }
          this.workspaceRepository
            .withManager(tx)
            .assign(workspace, input, { ignoreUndefined: true });
          authorize("update-any", workspace);
          for (const [field, value] of Object.entries(input)) {
            if (value !== undefined) {
              authorize("update-any", workspace, field);
            }
          }
          await tx.flush();
          return workspace;
        },
        { clear: true },
      ),
    ).catch((error: unknown) => {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException("Workspace slug is already taken");
      }
      throw error;
    });
    if (
      RequestContext.isActive() &&
      RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.id === id
    ) {
      this.authContextService.update({ selectedWorkspace: workspace });
    }
    return workspace;
  }

  /**
   * Deletes a named workspace using platform authorization and database cascades.
   * @param id - Identifier of the target record.
   * @returns Metadata of the deleted workspace.
   */
  @PreAuthorize("delete-any", Workspace)
  async deletePlatformWorkspace(id: string): Promise<Workspace> {
    this.assertCurrentWorkspaceCanChange(id);
    const workspace = await runAuthQuery(this.em, (em) =>
      em.transactional(
        async (tx) => {
          const workspace = await this.workspaceRepository
            .withManager(tx)
            .findOne({ id }, { lockMode: LockMode.PESSIMISTIC_WRITE });
          if (!workspace) {
            throw new NotFoundException("Workspace not found");
          }
          authorize("delete-any", workspace);
          await this.workspaceRepository.withManager(tx).nativeDelete({ id });
          return workspace;
        },
        { clear: true },
      ),
    );
    if (
      RequestContext.isActive() &&
      RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.id === id
    ) {
      this.authContextService.clearWorkspace();
    }
    return workspace;
  }

  /**
   * Returns the selected workspace after membership and instance read checks.
   * @returns Selected workspace, or null when none is available.
   */
  getCurrentWorkspace(): Workspace | null {
    if (!RequestContext.isActive()) {
      return null;
    }
    const workspace = RequestContext.get<Workspace | null>(SELECTED_WORKSPACE);
    const user = RequestContext.get(User);
    const member = getCurrentWorkspaceMember();
    if (user && workspace && !member) {
      throw new ForbiddenException(
        "The authenticated user is not a member of this workspace",
      );
    }
    if (workspace) {
      authorize(
        getCurrentApiKey()?.ownerType === "system_account"
          ? "read-any"
          : "read",
        workspace,
      );
    }
    return workspace ?? null;
  }

  private assertCurrentWorkspaceCanChange(id: string): void {
    if (
      RequestContext.isActive() &&
      RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.id === id &&
      this.em.isInTransaction()
    ) {
      throw new BadRequestException(
        "Change the current workspace outside an active transaction",
      );
    }
  }

  /**
   * Finds a workspace only when the current user is an active member.
   * @param id - Identifier of the record to access.
   * @param user - The user whose account is being accessed.
   * @returns Workspace when the user has an active membership, otherwise null.
   */
  async getUserWorkspace(id: string, user: User): Promise<Workspace | null> {
    return await this.findUserWorkspace({ id }, user);
  }

  /**
   * Finds a workspace by slug using the same access rules as lookup by ID.
   * @param slug - Workspace URL slug.
   * @param user - The user whose account is being accessed.
   * @returns Accessible workspace or null.
   */
  async getUserWorkspaceBySlug(
    slug: string,
    user: User,
  ): Promise<Workspace | null> {
    const parsed = urlIdentifierSchema.safeParse(slug);
    if (!parsed.success) {
      throw new BadRequestException("Invalid workspace slug");
    }
    return await this.findUserWorkspace({ slug: parsed.data }, user);
  }

  /**
   * Checks whether a workspace already uses a slug.
   * @param slug - Requested workspace slug.
   * @param user - Authenticated user making the request.
   * @returns Whether a workspace already uses the slug.
   */
  @PreAuthorize("create", Workspace)
  async slugExists(slug: string, user: User): Promise<boolean> {
    assertCurrentUser(user);
    const parsed = urlIdentifierSchema.safeParse(slug);
    if (!parsed.success) {
      throw new BadRequestException("Invalid workspace slug");
    }
    return (await this.workspaceRepository.count({ slug: parsed.data })) > 0;
  }

  private async findUserWorkspace(
    where: FilterQuery<Workspace>,
    user: User,
  ): Promise<Workspace | null> {
    assertCurrentUser(user);
    if (getCurrentApiKey()) {
      return await this.findOne(where);
    }
    assertUserSession(user);
    const workspace = await this.workspaceRepository.findOne(where);
    if (!workspace) {
      return null;
    }
    return (await this.findActiveWorkspaceMemberByUser(workspace, user))
      ? workspace
      : null;
  }

  /**
   * Paginates workspaces belonging to the current user's active memberships.
   * @param user - The user whose account is being accessed.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated workspaces joined by the user.
   */
  async getWorkspaceConnectionByUser(
    user: User,
    args: ConnectionArgsInterface<Workspace>,
  ): Promise<ConnectionResult<Workspace>> {
    assertUserSession(user);
    const memberships = this.workspaceMemberRepository
      .createQueryBuilder()
      .select("workspace")
      .where({ status: "ACTIVE", user: user.id });
    const connection = await new ConnectionManager(
      this.em as SqlEntityManager,
    ).find<Workspace>(WorkspaceConnection, args, {
      where: {
        id: { $in: memberships.toRaw() },
      },
    });
    return connection;
  }

  /**
   * Finds the selected workspace matching the supplied filter and read ability.
   * @param where - Conditions to translate into a database filter.
   * @returns Accessible workspace, or null if it is unavailable.
   */
  @PostAuthorize("read")
  async findOne(where: FilterQuery<Workspace>): Promise<Workspace | null> {
    const current = RequestContext.isActive()
      ? RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)
      : null;
    if (!current) {
      throw new ForbiddenException("A workspace must be selected");
    }
    assertCurrentWorkspace(current);
    authorize("read", current);
    return await this.workspaceRepository.findOne({
      $and: [where, { id: current.id }],
    });
  }

  /**
   * Creates a workspace and its owner membership atomically.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @returns Persisted workspace.
   */
  @PreAuthorize("create", Workspace)
  async createWorkspace(
    user: User,
    input: CreateWorkspaceOptions,
  ): Promise<Workspace> {
    assertCurrentUser(user);
    return await runAuthQuery(this.em, async (em) => {
      const fields = this.normalizeWorkspaceChanges(input);
      // The new workspace has no request session yet. Only this authorized
      // operation may bootstrap its owner outside the application's RLS scope.
      try {
        return await em.transactional(
          async (em) => {
            const workspace = this.workspaceRepository.withManager(em).create({
              ...fields,
              name: input.name,
              slug: fields.slug ?? generateUrlIdentifier(),
            });
            authorize("create", workspace);
            const member = this.workspaceMemberRepository
              .withManager(em)
              .create({
                name: user.name,
                email: user.email.trim().toLowerCase(),
                roles: [this.creatorRole],
                status: "ACTIVE",
                // Do not attach the caller's potentially dirty user to this fork.
                user: user.id,
                workspace,
              });

            await em.persist(workspace).persist(member).flush();
            return workspace;
          },
          { clear: true },
        );
      } catch (error) {
        if (error instanceof UniqueConstraintViolationException) {
          throw new ConflictException("Workspace slug is already taken");
        }
        throw error;
      }
    });
  }

  private async resolveWorkspace(
    workspace: Workspace | string,
  ): Promise<Workspace> {
    if (typeof workspace !== "string") {
      return workspace;
    }
    const entity = await this.workspaceRepository.findOne(
      { id: workspace },
      { refresh: true },
    );
    if (!entity) {
      throw new NotFoundException("Workspace not found");
    }
    return entity;
  }

  /**
   * Updates mutable workspace fields.
   * @param workspace - The workspace that scopes this operation.
   * @param input - Requested field values for the operation.
   * @returns Workspace after the requested changes.
   */
  @PreAuthorize("update", Workspace)
  async updateWorkspace(
    workspace: Workspace | string,
    input: UpdateWorkspaceOptions,
  ): Promise<Workspace> {
    workspace = await this.resolveWorkspace(workspace);
    assertCurrentWorkspace(workspace);
    authorize("update", workspace);
    input = this.normalizeWorkspaceChanges(input);
    if (this.em.isInTransaction()) {
      throw new BadRequestException(
        "Change the current workspace outside an active transaction",
      );
    }
    const id = workspace.id;
    try {
      workspace = await this.em.transactional(
        async (em) => {
          // Check and write the same locked, transaction-managed record.
          const entity = await this.workspaceRepository.withManager(em).findOne(
            { id },
            {
              refresh: true,
              lockMode: LockMode.PESSIMISTIC_WRITE,
            },
          );
          if (!entity) {
            throw new NotFoundException("Workspace not found");
          }
          authorize("update", entity);
          for (const [field, value] of Object.entries(input)) {
            if (value !== undefined) {
              authorize("update", entity, field);
            }
          }
          this.workspaceRepository
            .withManager(em)
            .assign(entity, input, { ignoreUndefined: true });
          authorize("update", entity);
          for (const [field, value] of Object.entries(input)) {
            if (value !== undefined) {
              authorize("update", entity, field);
            }
          }
          await em.flush();
          return entity;
        },
        { clear: true },
      );
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException("Workspace slug is already taken");
      }
      throw error;
    }
    if (RequestContext.isActive()) {
      this.authContextService.update({ selectedWorkspace: workspace });
    }
    return workspace;
  }

  private normalizeWorkspaceChanges(
    input: UpdateWorkspaceOptions,
  ): UpdateWorkspaceOptions {
    const parsed = urlIdentifierSchema.optional().safeParse(input.slug);
    if (!parsed.success) {
      throw new BadRequestException("Invalid workspace slug");
    }
    const preferences = regionalPreferencesSchema.safeParse({
      ...(input.timezone !== undefined && { timezone: input.timezone }),
      ...(input.language !== undefined && { language: input.language }),
    });
    if (!preferences.success) {
      throw new BadRequestException(
        preferences.error.issues[0]?.message ?? "Invalid regional preferences",
      );
    }
    return {
      ...(input.name !== undefined && { name: input.name }),
      ...(parsed.data !== undefined && { slug: parsed.data }),
      ...preferences.data,
    };
  }

  /**
   * Permanently deletes a workspace and cascades its dependent authentication records.
   * @param workspace - The workspace that scopes this operation.
   * @returns Metadata of the deleted workspace.
   */
  @PreAuthorize("delete", Workspace)
  async deleteWorkspace(workspace: Workspace | string): Promise<Workspace> {
    workspace = await this.resolveWorkspace(workspace);
    assertCurrentWorkspace(workspace);
    authorize("delete", workspace);

    if (this.em.isInTransaction()) {
      throw new BadRequestException(
        "Delete the workspace outside an active transaction",
      );
    }
    await this.em.transactional(
      async (em) => {
        await lockWorkspace(em, workspace);
        authorize("delete", workspace);
        const count = await this.workspaceRepository
          .withManager(em)
          .nativeDelete({
            id: workspace.id,
          });
        if (count !== 1) {
          throw new NotFoundException("Workspace not found");
        }
      },
      { clear: true },
    );
    this.authContextService.clearWorkspace();
    return workspace;
  }

  /**
   * Finds the active membership linking a user and workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param user - The user whose account is being accessed.
   * @returns Active membership for the user and workspace, or null.
   */
  private async findActiveWorkspaceMemberByUser(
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

  private get creatorRole(): string {
    return (
      this.authOptions.workspace?.creatorRole ?? DEFAULT_WORKSPACE_CREATOR_ROLE
    );
  }
}
