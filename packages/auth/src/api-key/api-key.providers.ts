import { EntityManager } from "@mikro-orm/core";
import type { Provider } from "@nestjs/common";

import { SystemAccountService } from "../admin/services/system-account.service.js";
import { featureProvider } from "../common/utils/feature-provider.util.js";
import { WorkspaceMemberRepository } from "../workspace/repositories/workspace-member.repository.js";
import { WorkspaceMemberService } from "../workspace/services/workspace-member.service.js";
import { SystemAccountRepository } from "./repositories/system-account.repository.js";
import { SystemApiKeyRepository } from "./repositories/system-api-key.repository.js";
import { UserApiKeyRepository } from "./repositories/user-api-key.repository.js";
import { WorkspaceApiKeyRepository } from "./repositories/workspace-api-key.repository.js";
import { ApiKeyService } from "./services/api-key.service.js";
import { SystemApiKeyService } from "./services/system-api-key.service.js";
import { UserApiKeyService } from "./services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "./services/workspace-api-key.service.js";

/** Credential scopes are registered independently from their owning identity features. */
export const apiKeyProviders: Provider[] = [
  featureProvider(
    UserApiKeyService,
    "userApiKey",
    [UserApiKeyRepository, EntityManager, ApiKeyService],
    (
      options,
      apiKeyRepo: UserApiKeyRepository,
      em: EntityManager,
      apiKeys: ApiKeyService,
    ) => new UserApiKeyService(apiKeyRepo, em, options, apiKeys),
  ),
  featureProvider(
    WorkspaceApiKeyService,
    "workspaceApiKey",
    [
      WorkspaceApiKeyRepository,
      WorkspaceMemberRepository,
      EntityManager,
      ApiKeyService,
      WorkspaceMemberService,
    ],
    (
      options,
      apiKeyRepo: WorkspaceApiKeyRepository,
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
      SystemApiKeyRepository,
      SystemAccountRepository,
      EntityManager,
      ApiKeyService,
      SystemAccountService,
    ],
    (
      options,
      apiKeyRepo: SystemApiKeyRepository,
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
