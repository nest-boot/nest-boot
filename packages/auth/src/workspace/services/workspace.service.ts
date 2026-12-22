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

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { urlIdentifierSchema } from "../../common/constants/url-identifier.constants.js";
import { PostAuthorize } from "../../common/decorators/post-authorize.decorator.js";
import { PreAuthorize } from "../../common/decorators/pre-authorize.decorator.js";
import { regionalPreferencesSchema } from "../../common/schemas/regional-preferences.schema.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { generateUrlIdentifier } from "../../common/utils/generate-url-identifier.util.js";
import { getCountAuthorization } from "../../common/utils/get-count-authorization.util.js";
import { getCurrentAccessCredential } from "../../common/utils/get-current-access-credential.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { runAuthQuery } from "../../common/utils/run-auth-query.util.js";
import { SELECTED_WORKSPACE } from "../../core/constants/auth.constants.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../../core/services/auth-context.service.js";
import { assertCurrentUser } from "../../core/utils/assert-current-user.util.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertUserSession } from "../../core/utils/assert-user-session.util.js";
import { createAuthDatabaseSession } from "../../core/utils/create-auth-database-session.util.js";
import { DEFAULT_WORKSPACE_CREATOR_ROLE } from "../constants/workspace.constants.js";
import { WorkspaceConnection } from "../dtos/workspace.connection.js";
import { Workspace } from "../entities/workspace.entity.js";
import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { CreateWorkspaceOptions } from "../interfaces/create-workspace-options.interface.js";
import type { UpdateWorkspaceOptions } from "../interfaces/update-workspace-options.interface.js";
import { WorkspaceRepository } from "../repositories/workspace.repository.js";
import { WorkspaceMemberRepository } from "../repositories/workspace-member.repository.js";
import { getCurrentWorkspaceMember } from "../utils/get-current-workspace-member.util.js";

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

  private assertPlatformRead(): void {
    // A workspace member can pass a type-level read check for one row.
    if (
      !resolveRequestPermissions(this.authOptions).user.includes(
        "admin.workspace:read",
      )
    ) {
      throw new ForbiddenException(
        "You are not allowed to read all workspaces",
      );
    }
  }

  /**
   * Lists every workspace after an explicit platform read grant.
   * @param args - Cursor pagination, ordering and filtering arguments.
   * @returns Page of workspaces authorized for platform access.
   */
  @PreAuthorize("read", Workspace)
  async getPlatformWorkspaceConnection(
    args: ConnectionArgsInterface<Workspace>,
  ): Promise<ConnectionResult<Workspace>> {
    this.assertPlatformRead();
    const page = await new ConnectionManager(this.em as SqlEntityManager).find(
      WorkspaceConnection,
      args,
      { where: {} },
    );
    for (const { node } of page.edges) {
      authorize("read", node);
    }
    return page;
  }

  /**
   * Counts workspaces through the platform administration boundary.
   * @param args - The search and filter arguments.
   * @returns The bounded count of matching workspaces.
   */
  async getPlatformWorkspaceCount(
    args: CountArgsInterface<Workspace>,
  ): Promise<Count> {
    this.assertPlatformRead();
    const assertMatch = getCountAuthorization("read", Workspace);
    return await new ConnectionManager(this.em as SqlEntityManager).count(
      WorkspaceConnection,
      args,
      { where: {}, assertMatch },
    );
  }

  /**
   * Reads a workspace without requiring a membership or selected workspace.
   * @param id - Identifier of the target record.
   * @returns Authorized workspace, or null when it is unavailable.
   */
  @PreAuthorize("read", Workspace)
  @PostAuthorize("read")
  async getPlatformWorkspace(id: string): Promise<Workspace | null> {
    this.assertPlatformRead();
    return await this.workspaceRepository.findOne({ id });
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
      authorize("read", workspace);
    }
    return workspace ?? null;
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
    if (getCurrentAccessCredential()) {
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
            const workspace = this.workspaceRepository.create({
              ...fields,
              name: input.name,
              slug: fields.slug ?? generateUrlIdentifier(),
            });
            authorize("create", workspace);
            const member = this.workspaceMemberRepository.create({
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

  /**
   * Updates mutable workspace fields.
   * @param workspace - Target workspace or its ID.
   * @param input - Requested field values for the operation.
   * @returns Workspace after the requested changes.
   */
  async updateWorkspace(
    workspace: Workspace | string,
    input: UpdateWorkspaceOptions,
  ): Promise<Workspace> {
    try {
      return await this.writeWorkspace(workspace, "update", input);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException("Workspace slug is already taken");
      }
      throw error;
    }
  }

  /**
   * Permanently deletes a workspace and its dependent records.
   * @param workspace - Target workspace or its ID.
   * @returns Metadata of the deleted workspace.
   */
  async deleteWorkspace(workspace: Workspace | string): Promise<Workspace> {
    return await this.writeWorkspace(workspace, "delete");
  }

  private async writeWorkspace(
    target: Workspace | string,
    operation: "update" | "delete",
    input: UpdateWorkspaceOptions = {},
  ): Promise<Workspace> {
    const id = typeof target === "string" ? target : target.id;
    const selected = RequestContext.isActive()
      ? RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)
      : null;
    authorize(operation, Workspace);
    const platform = resolveRequestPermissions(this.authOptions).user.includes(
      `admin.workspace:${operation}`,
    );
    if (!platform) {
      assertCurrentWorkspace({ id });
    }

    const current = this.em.getContext(false);
    const session = current.getSessionContext();
    if (current.isInTransaction() && (selected?.id === id || session)) {
      throw new BadRequestException(
        "Change the current workspace outside an active transaction",
      );
    }
    const changes =
      operation === "update" ? this.normalizeWorkspaceChanges(input) : {};
    // A platform grant targets one row. Never widen the caller's RLS session
    // or carry its membership and pending application writes to another tenant.
    const em =
      platform && session && session.variables?.["app.auth.workspace.id"] !== id
        ? current.fork({
            session: createAuthDatabaseSession({
              authenticated: true,
              workspaceId: id,
              selectedWorkspaceId: id,
            }),
          })
        : current;
    const workspace = await em.transactional(
      async (tx) => {
        const entity = await this.workspaceRepository.findOne(
          { id },
          {
            refresh: true,
            lockMode: LockMode.PESSIMISTIC_WRITE,
          },
        );
        if (!entity) {
          throw new NotFoundException("Workspace not found");
        }
        const check = () => {
          authorize(operation, entity);
          for (const field of Object.keys(changes)) {
            authorize(operation, entity, field);
          }
        };
        check();
        if (operation === "delete") {
          // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Clear the request scope only after exactly one row was deleted.
          const count = await this.workspaceRepository.nativeDelete({ id });
          if (count !== 1) {
            throw new NotFoundException("Workspace not found");
          }
        } else {
          this.workspaceRepository.assign(entity, changes, {
            ignoreUndefined: true,
          });
          // Conditional CASL rules must also allow the proposed row.
          check();
          await tx.flush();
        }
        return entity;
      },
      { clear: true },
    );

    if (selected?.id === id) {
      if (operation === "delete") {
        this.authContextService.clearWorkspace();
      } else {
        this.authContextService.update({ selectedWorkspace: workspace });
      }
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
      this.authOptions.features?.workspace?.creatorRole ??
      DEFAULT_WORKSPACE_CREATOR_ROLE
    );
  }
}
