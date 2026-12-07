import { Parent, ResolveField, Resolver } from "@nest-boot/graphql";

import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberService } from "../../workspace/services/workspace-member.service.js";
import { WorkspaceApiKey } from "../dtos/workspace-api-key.object.js";
import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";
import { resolveApiKeyRelation } from "../utils/resolve-api-key-relation.util.js";

/** Authorized member details for workspace credentials. */
@Resolver(() => WorkspaceApiKey)
export class WorkspaceApiKeyRelationResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param key - Identity or credential whose stored grants are being presented.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [WorkspaceApiKeyPermission])
  permissions(@Parent() key: WorkspaceApiKey): WorkspaceApiKeyPermission[] {
    return filterPermissionValues(key.permissions, WorkspaceApiKeyPermission);
  }

  constructor(
    private readonly workspaceMemberService: WorkspaceMemberService,
  ) {}

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async member(
    @Parent() key: WorkspaceApiKey,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(key, key.member, WorkspaceMember, (id) =>
      this.workspaceMemberService.getWorkspaceMember(id),
    );
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async createdBy(
    @Parent() key: WorkspaceApiKey,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(
      key,
      key.createdBy,
      WorkspaceMember,
      (id) => this.workspaceMemberService.getWorkspaceMember(id),
    );
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async lastModifiedBy(
    @Parent() key: WorkspaceApiKey,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(
      key,
      key.lastModifiedBy,
      WorkspaceMember,
      (id) => this.workspaceMemberService.getWorkspaceMember(id),
    );
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  async revokedBy(
    @Parent() key: WorkspaceApiKey,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(
      key,
      key.revokedBy,
      WorkspaceMember,
      (id) => this.workspaceMemberService.getWorkspaceMember(id),
    );
  }
}
