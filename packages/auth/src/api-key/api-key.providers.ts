import { EntityManager } from "@mikro-orm/core";
import type { Provider } from "@nestjs/common";

import { SystemAccountService } from "../admin/services/system-account.service.js";
import { featureProvider } from "../common/utils/feature-provider.util.js";
import { WorkspaceMemberRepository } from "../workspace/repositories/workspace-member.repository.js";
import { WorkspaceMemberService } from "../workspace/services/workspace-member.service.js";
import { ApiKeyRepository } from "./repositories/api-key.repository.js";
import { SystemAccountRepository } from "./repositories/system-account.repository.js";
import { ApiKeyService } from "./services/api-key.service.js";
import { SystemApiKeyService } from "./services/system-api-key.service.js";
import { UserApiKeyService } from "./services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "./services/workspace-api-key.service.js";

/** Credential scopes are registered independently from their owning identity features. */
export const apiKeyProviders: Provider[] = [
  featureProvider(
    UserApiKeyService,
    "userApiKey",
    [ApiKeyRepository, EntityManager, ApiKeyService],
    (
      options,
      apiKeyRepo: ApiKeyRepository,
      em: EntityManager,
      apiKeys: ApiKeyService,
    ) => new UserApiKeyService(apiKeyRepo, em, options, apiKeys),
  ),
  featureProvider(
    WorkspaceApiKeyService,
    "workspaceApiKey",
    [
      ApiKeyRepository,
      WorkspaceMemberRepository,
      EntityManager,
      ApiKeyService,
      WorkspaceMemberService,
    ],
    (
      options,
      apiKeyRepo: ApiKeyRepository,
      workspaceMemberRepo: WorkspaceMemberRepository,
      em: EntityManager,
      apiKeys: ApiKeyService,
      members: WorkspaceMemberService,
    ) =>
      new WorkspaceApiKeyService(
        apiKeyRepo,
        workspaceMemberRepo,
        em,
        options,
        apiKeys,
        members,
      ),
  ),
  featureProvider(
    SystemApiKeyService,
    "systemApiKeyManagement",
    [
      ApiKeyRepository,
      SystemAccountRepository,
      EntityManager,
      ApiKeyService,
      SystemAccountService,
    ],
    (
      options,
      apiKeyRepo: ApiKeyRepository,
      systemAccountRepo: SystemAccountRepository,
      em: EntityManager,
      apiKeys: ApiKeyService,
      accounts: SystemAccountService,
    ) =>
      new SystemApiKeyService(
        apiKeyRepo,
        systemAccountRepo,
        em,
        options,
        apiKeys,
        accounts,
      ),
  ),
];
