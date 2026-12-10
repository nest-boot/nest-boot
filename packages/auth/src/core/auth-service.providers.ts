import { EntityManager } from "@mikro-orm/core";

import { ApiKeyAuthenticationService } from "../api-key/services/api-key-authentication.service.js";
import { featureProvider } from "../common/utils/feature-provider.util.js";
import { WorkspaceService } from "../workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "../workspace/services/workspace-invitation.service.js";
import { WorkspaceInvitationLifecycleService } from "../workspace/services/workspace-invitation-lifecycle.service.js";
import { WorkspaceMemberService } from "../workspace/services/workspace-member.service.js";
import { WorkspaceMemberMutationService } from "../workspace/services/workspace-member-mutation.service.js";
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
    [EntityManager, AuthContextService],
    (options, em: EntityManager, context: AuthContextService) =>
      new WorkspaceService(em, options, context),
  ),
  featureProvider(
    WorkspaceMemberMutationService,
    "workspace",
    [EntityManager, AuthContextService],
    (options, em: EntityManager, context: AuthContextService) =>
      new WorkspaceMemberMutationService(em, options, context),
  ),
  featureProvider(
    WorkspaceMemberService,
    "workspace",
    [EntityManager, AuthContextService, WorkspaceMemberMutationService],
    (
      options,
      em: EntityManager,
      context: AuthContextService,
      mutations: WorkspaceMemberMutationService,
    ) => new WorkspaceMemberService(em, options, context, mutations),
  ),
  featureProvider(
    WorkspaceInvitationLifecycleService,
    "workspace",
    [EntityManager],
    (options, em: EntityManager) =>
      new WorkspaceInvitationLifecycleService(em, options),
  ),
  featureProvider(
    WorkspaceInvitationService,
    "workspace",
    [EntityManager, WorkspaceInvitationLifecycleService],
    (
      options,
      em: EntityManager,
      lifecycle: WorkspaceInvitationLifecycleService,
    ) => new WorkspaceInvitationService(em, options, lifecycle),
  ),
  featureProvider(
    ApiKeyAuthenticationService,
    "apiKey",
    [EntityManager],
    (options, em: EntityManager) =>
      new ApiKeyAuthenticationService(em, options),
  ),
];
