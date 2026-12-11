import { EntityManager } from "@mikro-orm/core";
import type { Provider } from "@nestjs/common";

import { SystemAccountService } from "../admin/services/system-account.service.js";
import { featureProvider } from "../common/utils/feature-provider.util.js";
import { WorkspaceMemberService } from "../workspace/services/workspace-member.service.js";
import { ApiKeyService } from "./services/api-key.service.js";
import { SystemApiKeyService } from "./services/system-api-key.service.js";
import { UserApiKeyService } from "./services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "./services/workspace-api-key.service.js";

/** Credential scopes are registered independently from their owning identity features. */
export const apiKeyProviders: Provider[] = [
  featureProvider(
    UserApiKeyService,
    "userApiKey",
    [EntityManager, ApiKeyService],
    (options, em: EntityManager, apiKeys: ApiKeyService) =>
      new UserApiKeyService(em, options, apiKeys),
  ),
  featureProvider(
    WorkspaceApiKeyService,
    "workspaceApiKey",
    [EntityManager, ApiKeyService, WorkspaceMemberService],
    (
      options,
      em: EntityManager,
      apiKeys: ApiKeyService,
      members: WorkspaceMemberService,
    ) => new WorkspaceApiKeyService(em, options, apiKeys, members),
  ),
  featureProvider(
    SystemApiKeyService,
    "systemApiKeyManagement",
    [EntityManager, ApiKeyService, SystemAccountService],
    (
      options,
      em: EntityManager,
      apiKeys: ApiKeyService,
      accounts: SystemAccountService,
    ) => new SystemApiKeyService(em, options, apiKeys, accounts),
  ),
];
