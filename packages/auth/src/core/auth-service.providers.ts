import { EntityManager } from "@mikro-orm/core";

import { ApiKeyRepository } from "../api-key/repositories/api-key.repository.js";
import { SystemAccountRepository } from "../api-key/repositories/system-account.repository.js";
import { ApiKeyAuthenticationService } from "../api-key/services/api-key-authentication.service.js";
import { featureProvider } from "../common/utils/feature-provider.util.js";
import { WorkspaceRepository } from "../workspace/repositories/workspace.repository.js";
import { WorkspaceInvitationRepository } from "../workspace/repositories/workspace-invitation.repository.js";
import { WorkspaceMemberRepository } from "../workspace/repositories/workspace-member.repository.js";
import { WorkspaceService } from "../workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "../workspace/services/workspace-invitation.service.js";
import { WorkspaceInvitationLifecycleService } from "../workspace/services/workspace-invitation-lifecycle.service.js";
import { WorkspaceMemberService } from "../workspace/services/workspace-member.service.js";
import { WorkspaceMemberMutationService } from "../workspace/services/workspace-member-mutation.service.js";
import { UserRepository } from "./repositories/user.repository.js";
import { AuthContextService } from "./services/auth-context.service.js";
import { SessionService } from "./services/session.service.js";
import { UserService } from "./services/user.service.js";

/** Standard providers; factories are limited to optional feature registration. */
export const authServiceProviders = [
  UserService,
  SessionService,
  featureProvider(
    WorkspaceService,
    "workspace",
    [
      WorkspaceRepository,
      WorkspaceMemberRepository,
      EntityManager,
      AuthContextService,
    ],
    (
      options,
      workspaceRepo: WorkspaceRepository,
      workspaceMemberRepo: WorkspaceMemberRepository,
      em: EntityManager,
      context: AuthContextService,
    ) =>
      new WorkspaceService(
        workspaceRepo,
        workspaceMemberRepo,
        em,
        options,
        context,
      ),
  ),
  featureProvider(
    WorkspaceMemberMutationService,
    "workspace",
    [
      WorkspaceRepository,
      WorkspaceInvitationRepository,
      WorkspaceMemberRepository,
      EntityManager,
      AuthContextService,
    ],
    (
      options,
      workspaceRepo: WorkspaceRepository,
      workspaceInvitationRepo: WorkspaceInvitationRepository,
      workspaceMemberRepo: WorkspaceMemberRepository,
      em: EntityManager,
      context: AuthContextService,
    ) =>
      new WorkspaceMemberMutationService(
        workspaceRepo,
        workspaceInvitationRepo,
        workspaceMemberRepo,
        em,
        options,
        context,
      ),
  ),
  featureProvider(
    WorkspaceMemberService,
    "workspace",
    [
      UserRepository,
      WorkspaceMemberRepository,
      EntityManager,
      WorkspaceMemberMutationService,
    ],
    (
      options,
      userRepo: UserRepository,
      workspaceMemberRepo: WorkspaceMemberRepository,
      em: EntityManager,
      mutations: WorkspaceMemberMutationService,
    ) =>
      new WorkspaceMemberService(
        userRepo,
        workspaceMemberRepo,
        em,
        options,
        mutations,
      ),
  ),
  featureProvider(
    WorkspaceInvitationLifecycleService,
    "workspace",
    [
      UserRepository,
      WorkspaceRepository,
      WorkspaceInvitationRepository,
      WorkspaceMemberRepository,
      EntityManager,
    ],
    (
      options,
      userRepo: UserRepository,
      workspaceRepo: WorkspaceRepository,
      workspaceInvitationRepo: WorkspaceInvitationRepository,
      workspaceMemberRepo: WorkspaceMemberRepository,
      em: EntityManager,
    ) =>
      new WorkspaceInvitationLifecycleService(
        userRepo,
        workspaceRepo,
        workspaceInvitationRepo,
        workspaceMemberRepo,
        em,
        options,
      ),
  ),
  featureProvider(
    WorkspaceInvitationService,
    "workspace",
    [
      UserRepository,
      WorkspaceRepository,
      WorkspaceInvitationRepository,
      EntityManager,
      WorkspaceInvitationLifecycleService,
    ],
    (
      options,
      userRepo: UserRepository,
      workspaceRepo: WorkspaceRepository,
      workspaceInvitationRepo: WorkspaceInvitationRepository,
      em: EntityManager,
      lifecycle: WorkspaceInvitationLifecycleService,
    ) =>
      new WorkspaceInvitationService(
        userRepo,
        workspaceRepo,
        workspaceInvitationRepo,
        em,
        lifecycle,
      ),
  ),
  featureProvider(
    ApiKeyAuthenticationService,
    "apiKey",
    [
      ApiKeyRepository,
      SystemAccountRepository,
      UserRepository,
      WorkspaceMemberRepository,
      EntityManager,
    ],
    (
      options,
      apiKeyRepo: ApiKeyRepository,
      systemAccountRepo: SystemAccountRepository,
      userRepo: UserRepository,
      workspaceMemberRepo: WorkspaceMemberRepository,
      em: EntityManager,
    ) =>
      new ApiKeyAuthenticationService(
        apiKeyRepo,
        systemAccountRepo,
        userRepo,
        workspaceMemberRepo,
        em,
        options,
      ),
  ),
];
