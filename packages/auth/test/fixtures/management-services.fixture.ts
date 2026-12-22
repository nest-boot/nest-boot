import type { EntityManager } from "@mikro-orm/core";
import type { HashService } from "@nest-boot/hash";

import { AdminUserService } from "../../src/admin/services/admin-user.service.js";
import { AdminUserCredentialService } from "../../src/admin/services/admin-user-credential.service.js";
import { AdminUserModerationService } from "../../src/admin/services/admin-user-moderation.service.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import type { AuthContextService } from "../../src/core/services/auth-context.service.js";
import type { SessionService } from "../../src/core/services/session.service.js";
import { WorkspaceInvitationService } from "../../src/workspace/services/workspace-invitation.service.js";
import { WorkspaceInvitationLifecycleService } from "../../src/workspace/services/workspace-invitation-lifecycle.service.js";
import { WorkspaceMemberService } from "../../src/workspace/services/workspace-member.service.js";
import { WorkspaceMemberMutationService } from "../../src/workspace/services/workspace-member-mutation.service.js";
import { testRepositories } from "./repositories.fixture.js";

/**
 * Constructs AdminUserService with mocked repositories for synchronous unit tests.
 * @param em - Mock manager for the unit test session.
 * @param options - Authentication feature configuration.
 * @param hash - Credential hasher.
 * @param deletion - User deletion collaborator.
 * @param context - Current authentication context.
 * @param sessions - Optional session service.
 * @returns The service with its mocked persistence dependencies.
 */
export function createTestAdminUserService(
  em: EntityManager,
  options: AuthModuleOptions,
  hash: HashService,
  deletion: ConstructorParameters<typeof AdminUserService>[3],
  context: AuthContextService,
  sessions?: SessionService,
) {
  const repositories = testRepositories(em);
  return new AdminUserService(
    repositories.user,
    em,
    options,
    deletion,
    context,
    sessions,
    new AdminUserCredentialService(
      repositories.account,
      repositories.user,
      em,
      options,
      hash,
    ),
    new AdminUserModerationService(
      repositories.session,
      repositories.user,
      em,
      options,
      context,
    ),
  );
}
/**
 * Constructs WorkspaceMemberService with mocked repositories for synchronous unit tests.
 * @param em - Mock manager for the unit test session.
 * @param options - Authentication feature configuration.
 * @param context - Current authentication context.
 * @returns The service with its mocked persistence dependencies.
 */
export function createTestWorkspaceMemberService(
  em: EntityManager,
  options: AuthModuleOptions,
  context: AuthContextService,
) {
  const repositories = testRepositories(em);
  return new WorkspaceMemberService(
    repositories.user,
    repositories.workspaceMember,
    em,
    options,
    new WorkspaceMemberMutationService(
      repositories.workspace,
      repositories.workspaceInvitation,
      repositories.workspaceMember,
      em,
      options,
      context,
    ),
  );
}
/**
 * Constructs WorkspaceInvitationService with mocked repositories for synchronous unit tests.
 * @param em - Mock manager for the unit test session.
 * @param options - Authentication feature configuration.
 * @returns The service with its mocked persistence dependencies.
 */
export function createTestWorkspaceInvitationService(
  em: EntityManager,
  options: AuthModuleOptions = {},
) {
  const repositories = testRepositories(em);
  return new WorkspaceInvitationService(
    repositories.user,
    repositories.workspace,
    repositories.workspaceInvitation,
    em,
    new WorkspaceInvitationLifecycleService(
      repositories.user,
      repositories.workspace,
      repositories.workspaceInvitation,
      repositories.workspaceMember,
      em,
      options,
    ),
  );
}
