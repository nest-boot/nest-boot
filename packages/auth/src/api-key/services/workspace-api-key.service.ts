import {
  EntityManager,
  type FilterObject,
  ref,
  Reference,
} from "@mikro-orm/core";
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
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { GraphQLResolveInfo } from "graphql";

import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { assertApiKeyPermissionCeiling } from "../../common/utils/assert-api-key-permission-ceiling.util.js";
import { assertCanGrantPermissions } from "../../common/utils/assert-can-grant-permissions.util.js";
import { assertPermissionCeiling } from "../../common/utils/assert-permission-ceiling.util.js";
import { authorize } from "../../common/utils/authorize.util.js";
import { canGrantPermissions } from "../../common/utils/can-grant-permissions.util.js";
import { resolveRequestPermissions } from "../../common/utils/resolve-request-permissions.util.js";
import { resolveWorkspaceMemberPermissions } from "../../common/utils/resolve-workspace-member-permissions.util.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertCurrentWorkspace } from "../../core/utils/assert-current-workspace.util.js";
import { assertCurrentWorkspaceMember } from "../../core/utils/assert-current-workspace-member.util.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberRepository } from "../../workspace/repositories/workspace-member.repository.js";
import { WorkspaceMemberService } from "../../workspace/services/workspace-member.service.js";
import { WorkspaceApiKeyConnection } from "../dtos/workspace-api-key.connection.js";
import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import type { WorkspaceApiKeyPermissionOption } from "../dtos/workspace-api-key-permission-option.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../entities/workspace-api-key.entity.js";
import type { CreateWorkspaceApiKeyOptions } from "../interfaces/create-workspace-api-key-options.interface.js";
import type { CreatedApiKey } from "../interfaces/created-api-key.interface.js";
import type { UpdateApiKeyOptions } from "../interfaces/update-api-key-options.interface.js";
import { ApiKeyRepository } from "../repositories/api-key.repository.js";
import type { OwnedApiKey } from "../types/owned-api-key.type.js";
import { assertApiKeyFeature } from "../utils/assert-api-key-feature.util.js";
import { assertApiKeyOwner } from "../utils/assert-api-key-owner.util.js";
import { getCurrentApiKey } from "../utils/get-current-api-key.util.js";
import { normalizeApiKeyPermissions } from "../utils/normalize-api-key-permissions.util.js";
import { resolveApiKeyPermissionCatalog } from "../utils/resolve-api-key-permission-catalog.util.js";
import { toApiKeyView } from "../utils/to-api-key-view.util.js";
import { ApiKeyService } from "./api-key.service.js";

/** Manages member-owned, workspace-scoped API keys within the current request's authorization scope. */
@Injectable()
export class WorkspaceApiKeyService {
  private readonly logger = new Logger(WorkspaceApiKeyService.name);

  /**
   * Creates an API-key domain service.
   * @param apiKeyRepository - Repository for api key records.
   * @param workspaceMemberRepository - Repository for workspace member records.
   * @param em - Entity manager used for persistence.
   * @param authOptions - Authentication module configuration.
   * @param apiKeyService - Shared credential persistence service.
   * @param workspaceMemberService - Workspace service-account creation service.
   */
  constructor(
    private readonly apiKeyRepository: ApiKeyRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
    protected readonly em: EntityManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly authOptions: AuthModuleOptions = {},
    private readonly apiKeyService: ApiKeyService,
    private readonly workspaceMemberService: WorkspaceMemberService,
  ) {}

  /**
   * Lists API-key grants available to the caller in the selected workspace.
   * @param workspace - The workspace that scopes this operation.
   * @returns WorkspaceMember API key permission choices with defaults and grant availability.
   */
  getWorkspaceApiKeyPermissions(
    workspace: Workspace,
  ): WorkspaceApiKeyPermissionOption[] {
    assertApiKeyFeature(this.authOptions, "workspaceApiKey");
    assertCurrentWorkspace(workspace);
    const { permissions, allowed, defaults } = resolveApiKeyPermissionCatalog(
      this.authOptions,
      "member",
    );
    const allowedSet = new Set(allowed);
    return permissions.map((permission) => ({
      permission,
      default: defaults.includes(permission),
      grantable:
        allowedSet.has(permission) &&
        canGrantPermissions(this.authOptions, "workspace", [permission]),
    }));
  }

  /**
   * Returns a member-owned key in the selected workspace and within the caller's scope.
   * @param id - Identifier of the record to access.
   * @param workspace - The workspace that scopes this operation.
   * @returns Matching API key metadata with the credential hash omitted, or null.
   */
  async getWorkspaceApiKey(
    id: string,
    workspace: Workspace,
  ): Promise<WorkspaceApiKey | null> {
    assertApiKeyFeature(this.authOptions, "workspaceApiKey");
    this.assertWorkspacePrincipal(workspace);
    authorize("read", WorkspaceApiKey);
    const apiKey = await this.getVisibleApiKey(id, workspace);
    if (apiKey) {
      authorize("read", apiKey);
    }
    return apiKey ? toApiKeyView(apiKey) : null;
  }

  /**
   * Paginates all selected-workspace member keys within the caller's permission ceilings.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @param memberOrInfo - Optional parent member or legacy GraphQL selection metadata.
   * @param legacyMember - Parent member in the former four-argument call.
   * @returns Paginated member API key metadata with credential hashes omitted.
   */
  async getWorkspaceApiKeyConnection(
    workspace: Workspace,
    args: ConnectionArgsInterface<ApiKey>,
    memberOrInfo?: WorkspaceMember | GraphQLResolveInfo,
    legacyMember?: WorkspaceMember,
  ): Promise<ConnectionResult<WorkspaceApiKey>> {
    assertApiKeyFeature(this.authOptions, "workspaceApiKey");
    this.assertWorkspacePrincipal(workspace);
    authorize("read", WorkspaceApiKey);
    const where = this.getOwnedListFilter(workspace);
    const member =
      legacyMember ??
      (memberOrInfo && "fieldNodes" in memberOrInfo ? undefined : memberOrInfo);
    if (member) {
      authorize("read", member);
      if (member.workspace.id !== workspace.id) {
        throw new ForbiddenException(
          "WorkspaceMember does not belong to the selected workspace",
        );
      }
    }
    const connection = await new ConnectionManager(
      this.em as SqlEntityManager,
    ).find(WorkspaceApiKeyConnection, args, {
      where: member ? { $and: [where, { member }] } : where,
      populate: ["member"],
      exclude: ["key"],
    });
    // Reject the whole page rather than silently changing cursor pagination.
    for (const { node } of connection.edges) {
      authorize("read", node);
    }
    return {
      ...connection,
      edges: connection.edges.map((edge) => {
        assertApiKeyOwner(edge.node, "workspace_member");
        return { ...edge, node: toApiKeyView(edge.node) };
      }),
    };
  }

  /**
   * Creates an API key owned by a workspace member.
   * @param workspace - The workspace that scopes this operation.
   * @param options - Configuration for this operation.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  async createWorkspaceApiKey(
    workspace: Workspace,
    options: CreateWorkspaceApiKeyOptions,
  ): Promise<CreatedApiKey<WorkspaceApiKey>> {
    assertApiKeyFeature(this.authOptions, "workspaceApiKey");
    this.assertWorkspacePrincipal(workspace);
    authorize("write", WorkspaceApiKey);
    const permissions = normalizeApiKeyPermissions(
      this.authOptions,
      "member",
      options.permissions,
    );
    return await this.createKey(workspace, options, permissions);
  }

  /**
   * Updates a member-owned key in the selected workspace.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Updated API key metadata without the stored credential hash.
   */
  async updateWorkspaceApiKey(
    id: string,
    input: UpdateApiKeyOptions,
  ): Promise<WorkspaceApiKey> {
    assertApiKeyFeature(this.authOptions, "workspaceApiKey");
    authorize("write", WorkspaceApiKey);
    const apiKey = await this.findWritableApiKey(id);
    authorize("write", apiKey);
    if (apiKey.revokedAt) {
      throw new BadRequestException("API key is revoked");
    }
    const permissions =
      input.permissions === undefined
        ? undefined
        : normalizeApiKeyPermissions(
            this.authOptions,
            "member",
            input.permissions ?? [],
          );
    // Naming a key must not rewrite or expand retired grants.
    // Expiration changes can restore access to an expired key, so validate them.
    if (permissions !== undefined || input.expiresAt !== undefined) {
      const finalPermissions =
        permissions ??
        normalizeApiKeyPermissions(
          this.authOptions,
          "member",
          apiKey.permissions ?? [],
        );
      this.assertWorkspaceMemberPermissionCeiling(
        Reference.unwrapReference(apiKey.owner),
        finalPermissions,
      );
    }
    return toApiKeyView(
      await this.apiKeyService.update(apiKey, input, permissions, {
        workspaceMember: this.currentActorMember(),
      }),
    );
  }

  /**
   * Permanently revokes a credential while retaining its audit metadata.
   * @param id - Identifier of the credential.
   * @returns Retained metadata with its revocation timestamp.
   */
  async revokeWorkspaceApiKey(id: string): Promise<WorkspaceApiKey> {
    assertApiKeyFeature(this.authOptions, "workspaceApiKey");
    authorize("write", WorkspaceApiKey);
    const key = await this.findWritableApiKey(id);
    authorize("write", key);
    return toApiKeyView(
      await this.apiKeyService.revoke(key, {
        workspaceMember: this.currentActorMember(),
      }),
    );
  }

  private async getCreationWorkspaceMember(
    workspace: Workspace,
    owner: WorkspaceMember | string,
  ): Promise<WorkspaceMember> {
    const member =
      typeof owner === "string"
        ? await this.workspaceMemberRepository.findOne(
            { id: owner, workspace },
            { populate: ["workspace", "user"], refresh: true },
          )
        : owner;
    if (!member) {
      throw new NotFoundException("Workspace member not found");
    }
    if (member.status !== "ACTIVE") {
      throw new ForbiddenException("An active workspace member is required");
    }
    if (member.workspace.id !== workspace.id) {
      throw new ForbiddenException(
        "The operation belongs to another workspace",
      );
    }
    if (
      member.type !== "SERVICE_ACCOUNT" &&
      (!RequestContext.get(User) ||
        !member.user ||
        member.user.id !== RequestContext.get(User)?.id)
    ) {
      throw new ForbiddenException(
        "You may only create API keys for yourself or a service account",
      );
    }
    return member;
  }

  private async createKey(
    workspace: Workspace,
    options: CreateWorkspaceApiKeyOptions,
    permissions: string[],
  ): Promise<CreatedApiKey<WorkspaceApiKey>> {
    const { apiKey, data } = this.apiKeyService.prepareCreation(
      options,
      permissions,
      this.authOptions.features?.apiKey?.workspace?.defaultPrefix ?? "ws_",
    );
    const entity = await this.em.transactional(
      async (em) => {
        const member =
          options.member !== undefined
            ? await this.getCreationWorkspaceMember(workspace, options.member)
            : await this.workspaceMemberService.addWorkspaceServiceAccount(
                workspace,
                options.name,
                permissions.length ? { roles: [], permissions } : {},
              );
        this.assertWorkspaceMemberPermissionCeiling(member, permissions);
        const actor = this.currentActorMember();
        const actorRef = actor ? ref(WorkspaceMember, actor) : null;
        const now = new Date();
        const entity = this.apiKeyRepository.createScoped(
          WorkspaceApiKeyEntity,
          {
            ...data,
            member,
            createdByWorkspaceMember: actorRef,
            lastModifiedAt: now,
            lastModifiedByWorkspaceMember: actorRef,
          },
        );
        assertApiKeyOwner(entity, "workspace_member");
        this.apiKeyService.authorizeCreation(entity, options);
        await em.persist(entity).flush();
        return entity;
      },
      { clear: true },
    );
    this.logger.log("API key created", {
      apiKeyId: entity.id,
      ownerId: entity.owner.id,
      ownerType: "workspace_member",
    });
    return { apiKey, entity: toApiKeyView(entity) };
  }

  private async getVisibleApiKey(
    id: string,
    workspace: Workspace,
  ): Promise<OwnedApiKey<"workspace_member"> | null> {
    const apiKey = await this.apiKeyRepository.findOne(
      {
        $and: [{ id }, this.getOwnedListFilter(workspace)],
      },
      { populate: ["member"], exclude: ["key"] },
    );
    if (!apiKey) {
      return null;
    }
    assertApiKeyOwner(apiKey, "workspace_member");
    if (apiKey.member) {
      await this.workspaceMemberRepository.populate(
        Reference.unwrapReference(apiKey.member),
        ["workspace"],
      );
    }
    this.assertWorkspace(apiKey, workspace);
    assertApiKeyPermissionCeiling(this.authOptions, apiKey.permissions ?? []);
    return apiKey;
  }

  private async findWritableApiKey(
    id: string,
  ): Promise<OwnedApiKey<"workspace_member">> {
    const apiKey = await this.apiKeyRepository.findOne(
      { id, kind: "workspace_member" },
      {
        populate: ["member"],
        exclude: ["key"],
        refresh: true,
      },
    );
    if (apiKey?.ownerType !== "workspace_member") {
      throw new NotFoundException("API key not found");
    }
    assertApiKeyOwner(apiKey, "workspace_member");
    if (apiKey.member) {
      await this.workspaceMemberRepository.populate(
        Reference.unwrapReference(apiKey.member),
        ["workspace"],
      );
    }
    this.assertWorkspacePrincipal(this.unwrapWorkspace(apiKey));
    assertApiKeyPermissionCeiling(this.authOptions, apiKey.permissions ?? []);
    return apiKey;
  }

  private getOwnedListFilter(workspace: Workspace): FilterObject<ApiKey> {
    const ceiling = resolveRequestPermissions(this.authOptions).apiKey;
    return {
      kind: "workspace_member",
      member: {
        $in: this.workspaceMemberRepository
          .createQueryBuilder()
          .select("id")
          .where({ workspace: workspace.id })
          .toRaw(),
      },
      ...(ceiling !== null
        ? { permissions: { $contained: ceiling, $ne: [] } }
        : {}),
    };
  }

  private assertWorkspacePrincipal(workspace: Workspace): void {
    assertCurrentWorkspace(workspace);
    const apiKey = getCurrentApiKey();
    if (apiKey?.ownerType === "workspace_member") {
      this.assertWorkspace(apiKey, workspace);
    }
    const member = RequestContext.get(WorkspaceMember);
    if (member?.status !== "ACTIVE") {
      throw new ForbiddenException("An active workspace member is required");
    }
    assertCurrentWorkspaceMember(member);
    if (Reference.unwrapReference(member.workspace).id !== workspace.id) {
      throw new ForbiddenException(
        "Workspace member does not belong to this workspace",
      );
    }
  }

  private assertWorkspace(
    apiKey: Pick<ApiKey, "member">,
    expectedWorkspace: Workspace,
  ): void {
    const workspace = this.unwrapWorkspace(apiKey);
    if (workspace.id !== expectedWorkspace.id) {
      throw new ForbiddenException(
        "You are not allowed to access this API key",
      );
    }
  }

  private unwrapWorkspace(apiKey: Pick<ApiKey, "member">): Workspace {
    if (!apiKey.member) {
      throw new ForbiddenException("API key owner is missing");
    }
    return Reference.unwrapReference(
      Reference.unwrapReference(apiKey.member).workspace,
    );
  }

  private assertWorkspaceMemberPermissionCeiling(
    member: WorkspaceMember,
    permissions: readonly string[],
  ): void {
    const ownerPermissions = resolveWorkspaceMemberPermissions(
      this.authOptions,
      member,
    );
    if (!permissions.length) {
      assertApiKeyPermissionCeiling(this.authOptions, permissions);
    }
    assertPermissionCeiling(
      permissions,
      ownerPermissions,
      "WorkspaceMember API key permissions exceed owner permissions",
    );
    assertCanGrantPermissions(
      this.authOptions,
      "workspace",
      permissions.length ? permissions : ownerPermissions,
    );
  }

  private currentActorMember(): WorkspaceMember | null {
    return RequestContext.get(WorkspaceMember) ?? null;
  }
}
