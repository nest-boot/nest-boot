import { Reference } from "@mikro-orm/core";
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { ConnectionArgsInterface } from "@nest-boot/graphql-connection";

import { SelectedWorkspace } from "../../workspace/decorators/selected-workspace.decorator.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { CreateWorkspaceApiKeyInput } from "../dtos/create-workspace-api-key.input.js";
import { CreateWorkspaceApiKeyResult } from "../dtos/create-workspace-api-key-result.object.js";
import { UpdateWorkspaceApiKeyInput } from "../dtos/update-workspace-api-key.input.js";
import { WorkspaceApiKeyConnection } from "../dtos/workspace-api-key.connection.js";
import { WorkspaceApiKeyConnectionArgs } from "../dtos/workspace-api-key-connection.args.js";
import { WorkspaceApiKeyPermissionOption } from "../dtos/workspace-api-key-permission-option.object.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { WorkspaceApiKeyService } from "../services/workspace-api-key.service.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/** Optional workspace member credential API. */
@Resolver(() => WorkspaceMember)
export class WorkspaceApiKeyResolver {
  /** WorkspaceMember API-key domain service. */
  readonly apiKeyService: WorkspaceApiKeyService;

  /**
   * Creates the member API-key resolver.
   * @param workspaceApiKeyService - Service for validating or managing API keys.
   */
  constructor(workspaceApiKeyService: WorkspaceApiKeyService) {
    this.apiKeyService = workspaceApiKeyService;
  }

  /**
   * Lists permission choices for keys owned by the selected workspace.
   * @param workspace - The workspace that scopes this operation.
   * @returns Permission choices and grant availability for member API keys.
   */
  @Query(() => [WorkspaceApiKeyPermissionOption], {
    description:
      "Lists permission options available for workspace API keys in the selected workspace.",
  })
  workspaceApiKeyPermissions(
    @SelectedWorkspace() workspace: Workspace,
  ): WorkspaceApiKeyPermissionOption[] {
    return this.apiKeyService.getWorkspaceApiKeyPermissions(workspace);
  }

  /**
   * Creates a credential and returns its plaintext once.
   * @param input - Requested field values for the operation.
   * @param workspace - The workspace that scopes this operation.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  @Mutation(() => CreateWorkspaceApiKeyResult, {
    description:
      "Issues a new workspace API key in the selected workspace and returns its plaintext token once.",
  })
  async createWorkspaceApiKey(
    @Args("input", {
      description:
        "Owning member (optional), display name, expiration, prefix, and scoped permissions.",
    })
    input: CreateWorkspaceApiKeyInput,
    @SelectedWorkspace() workspace: Workspace,
  ): Promise<CreateWorkspaceApiKeyResult> {
    const { memberId, ...options } = input;
    return await this.apiKeyService.createWorkspaceApiKey(workspace, {
      ...options,
      ...(memberId ? { member: memberId } : {}),
    });
  }

  /**
   * Updates a credential owned by the current workspace.
   * @param id - Identifier of the record to access.
   * @param input - Requested field values for the operation.
   * @returns Updated API key metadata without the stored credential hash.
   */
  @Mutation(() => WorkspaceApiKey, {
    description:
      "Updates the display name, expiration, or permissions of an active workspace API key.",
  })
  async updateWorkspaceApiKey(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace API key to update.",
    })
    id: string,
    @Args("input", {
      description: "Partial changes to apply to the workspace API key.",
    })
    input: UpdateWorkspaceApiKeyInput,
  ): Promise<ApiKeyRecord<WorkspaceApiKey>> {
    return await this.apiKeyService.updateWorkspaceApiKey(id, input);
  }

  /**
   * Permanently revokes a key while retaining its audit record.
   * @param id - Identifier of the credential.
   * @returns Retained credential metadata.
   */
  @Mutation(() => WorkspaceApiKey, {
    description:
      "Permanently revokes a workspace API key while retaining its audit metadata.",
  })
  revokeWorkspaceApiKey(
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace API key to revoke.",
    })
    id: string,
  ) {
    return this.apiKeyService.revokeWorkspaceApiKey(id);
  }

  /**
   * Lists credentials belonging to this member within the selected workspace.
   * @param member - Owning workspace identity.
   * @param args - Pagination, filtering and ordering arguments.
   * @returns Authorized metadata belonging to this member only.
   */
  @ResolveField(() => WorkspaceApiKeyConnection, {
    description:
      "Workspace API keys owned by this workspace member, including active and revoked keys.",
  })
  apiKeys(
    @Parent() member: WorkspaceMember,
    @Args({ type: () => WorkspaceApiKeyConnectionArgs })
    args: ConnectionArgsInterface<ApiKey>,
  ) {
    return this.apiKeyService.getWorkspaceApiKeyConnection(
      Reference.unwrapReference(member.workspace),
      args,
      member,
    );
  }
}
