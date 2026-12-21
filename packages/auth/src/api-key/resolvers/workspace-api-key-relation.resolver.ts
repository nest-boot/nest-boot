import { Info, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { GraphQLResolveInfo } from "graphql";

import { filterPermissionValues } from "../../common/utils/filter-permission-values.util.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberService } from "../../workspace/services/workspace-member.service.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { WorkspaceApiKeyPermission } from "../enums/workspace-api-key-permission.enum.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";
import { resolveApiKeyRelation } from "../utils/resolve-api-key-relation.util.js";

/** Authorized member details for workspace credentials. */
@Resolver(() => WorkspaceApiKey)
export class WorkspaceApiKeyRelationResolver {
  /**
   * Resolves grants supported by the current GraphQL permission catalog.
   * @param key - Identity or credential whose stored grants are being presented.
   * @param info - Field metadata from the current schema.
   * @returns Serializable permission values without mutating effective grants.
   */
  @ResolveField(() => [WorkspaceApiKeyPermission], {
    description:
      "Scoped workspace permissions granted to this API key (an empty list inherits the owning member's allowed permissions).",
  })
  permissions(
    @Parent() key: ApiKeyRecord<WorkspaceApiKey>,
    @Info() info: Pick<GraphQLResolveInfo, "returnType">,
  ): string[] {
    return filterPermissionValues(key.permissions, info.returnType);
  }

  constructor(
    private readonly workspaceMemberService: WorkspaceMemberService,
  ) {}

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      "The `WorkspaceMember` (typically a service account) that owns this API key, or null if unreadable.",
  })
  async member(
    @Parent() key: ApiKeyRecord<WorkspaceApiKey>,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(key, key.member, WorkspaceMember, (id) =>
      this.workspaceMemberService.getWorkspaceMember(id),
    );
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      "The workspace member who created this API key, or null if removed or unreadable.",
  })
  async createdBy(
    @Parent() key: ApiKeyRecord<WorkspaceApiKey>,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(
      key,
      key.createdByWorkspaceMember,
      WorkspaceMember,
      (id) => this.workspaceMemberService.getWorkspaceMember(id),
    );
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      "The workspace member who last modified this API key, or null if unmodified or unreadable.",
  })
  async lastModifiedBy(
    @Parent() key: ApiKeyRecord<WorkspaceApiKey>,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(
      key,
      key.lastModifiedByWorkspaceMember,
      WorkspaceMember,
      (id) => this.workspaceMemberService.getWorkspaceMember(id),
    );
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      "The workspace member who permanently revoked this API key, or null while active or if unreadable.",
  })
  async revokedBy(
    @Parent() key: ApiKeyRecord<WorkspaceApiKey>,
  ): Promise<WorkspaceMember | null> {
    return await resolveApiKeyRelation(
      key,
      key.revokedByWorkspaceMember,
      WorkspaceMember,
      (id) => this.workspaceMemberService.getWorkspaceMember(id),
    );
  }
}
