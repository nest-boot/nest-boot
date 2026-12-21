import {
  Args,
  ID,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type { ConnectionArgsInterface } from "@nest-boot/graphql-connection";

import { SelectedWorkspace } from "../../workspace/decorators/selected-workspace.decorator.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceApiKeyConnection } from "../dtos/workspace-api-key.connection.js";
import { WorkspaceApiKeyConnectionArgs } from "../dtos/workspace-api-key-connection.args.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { WorkspaceApiKeyService } from "../services/workspace-api-key.service.js";
import type { ApiKeyRecord } from "../types/api-key-record.type.js";

/** Optional selected-workspace credential aggregation. */
@Resolver(() => Workspace)
export class WorkspaceApiKeyConnectionResolver {
  readonly apiKeyService: WorkspaceApiKeyService;

  /**
   * Creates this resolver.
   * @param workspaceApiKeyService - Workspace credential operations.
   */
  constructor(workspaceApiKeyService: WorkspaceApiKeyService) {
    this.apiKeyService = workspaceApiKeyService;
  }

  /**
   * Returns an accessible API key owned by the parent workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param id - Identifier of the record to access.
   * @returns Accessible API key metadata, or null if unavailable.
   */
  @ResolveField(() => WorkspaceApiKey, {
    nullable: true,
    description:
      "Finds a workspace API key belonging to this workspace by ID, or returns null if not found.",
  })
  async apiKey(
    @Parent() workspace: Workspace,
    @Args("id", {
      type: () => ID,
      description: "ID of the workspace API key to fetch.",
    })
    id: string,
  ): Promise<ApiKeyRecord<WorkspaceApiKey> | null> {
    return await this.apiKeyService.getWorkspaceApiKey(id, workspace);
  }

  /**
   * Paginates credentials across members of the selected workspace.
   * @param workspace - The workspace that scopes this operation.
   * @param args - Pagination, filtering, and ordering arguments.
   * @returns Paginated API key metadata with credential hashes omitted.
   */
  @Query(() => WorkspaceApiKeyConnection, {
    description:
      "Lists workspace API keys across members of the selected workspace, with secret key hashes omitted.",
  })
  async workspaceApiKeys(
    @SelectedWorkspace() workspace: Workspace,
    @Args({ type: () => WorkspaceApiKeyConnectionArgs })
    args: ConnectionArgsInterface<ApiKey>,
  ) {
    return await this.apiKeyService.getWorkspaceApiKeyConnection(
      workspace,
      args,
    );
  }
}
