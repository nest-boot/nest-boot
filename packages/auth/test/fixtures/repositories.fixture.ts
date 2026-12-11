import {
  EntityManager,
  type EntityName,
  TransactionContext,
} from "@mikro-orm/core";
import type { BaseEntity, EntityRepository } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";
import { vi } from "vitest";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { ApiKeyRepository } from "../../src/api-key/repositories/api-key.repository.js";
import { SystemAccountRepository } from "../../src/api-key/repositories/system-account.repository.js";
import { Account } from "../../src/core/entities/account.entity.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import { AccountRepository } from "../../src/core/repositories/account.repository.js";
import { SessionRepository } from "../../src/core/repositories/session.repository.js";
import { UserRepository } from "../../src/core/repositories/user.repository.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../src/workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { WorkspaceRepository } from "../../src/workspace/repositories/workspace.repository.js";
import { WorkspaceInvitationRepository } from "../../src/workspace/repositories/workspace-invitation.repository.js";
import { WorkspaceMemberRepository } from "../../src/workspace/repositories/workspace-member.repository.js";

type SqlManager = ConstructorParameters<typeof AccountRepository>[0];

/**
 * @param manager - Standalone or mocked manager supplied to the service.
 * @returns Repositories normally supplied by Nest.
 */
export function testRepositories(manager?: unknown) {
  /**
   *
   * @param RepositoryClass - Concrete repository used by the service.
   * @param entity - Mapped entity class.
   * @returns A repository that uses the supplied manager for each operation.
   */
  function bind<E extends BaseEntity, R extends EntityRepository<E>>(
    RepositoryClass: new (em: SqlManager, entity: EntityName<E>) => R,
    entity: EntityName<E>,
  ): R {
    if (manager instanceof EntityManager) {
      const em = manager.global
        ? manager
        : manager.fork({ useContext: true, keepTransactionContext: true });
      return new RepositoryClass(em as SqlManager, entity);
    }
    // Manager doubles do not implement MikroORM's transaction/request context resolution.
    const repository = new RepositoryClass(manager as SqlManager, entity);
    const contextualRepository: EntityRepository<E> = repository;
    vi.spyOn(contextualRepository, "getEntityManager").mockImplementation(
      () =>
        (TransactionContext.getEntityManager() ??
          (RequestContext.isActive()
            ? RequestContext.get(EntityManager)
            : undefined) ??
          manager) as SqlManager,
    );
    vi.spyOn(
      repository as { withManager(fork: EntityManager): unknown },
      "withManager",
    ).mockImplementation(
      (fork: EntityManager) => new RepositoryClass(fork as SqlManager, entity),
    );
    return repository;
  }
  return {
    get account() {
      return bind(AccountRepository, Account);
    },
    get apiKey() {
      return bind(ApiKeyRepository, ApiKey);
    },
    get session() {
      return bind(SessionRepository, Session);
    },
    get systemAccount() {
      return bind(SystemAccountRepository, SystemAccount);
    },
    get user() {
      return bind(UserRepository, User);
    },
    get workspace() {
      return bind(WorkspaceRepository, Workspace);
    },
    get workspaceInvitation() {
      return bind(WorkspaceInvitationRepository, WorkspaceInvitation);
    },
    get workspaceMember() {
      return bind(WorkspaceMemberRepository, WorkspaceMember);
    },
  };
}

/**
 * @param manager - Persistence mock shared by the service graph.
 * @returns Nest provider overrides for a standalone service test.
 */
export function testRepositoryProviders(manager: unknown) {
  const r = testRepositories(manager);
  return [
    { provide: WorkspaceMemberRepository, useValue: r.workspaceMember },
    { provide: WorkspaceInvitationRepository, useValue: r.workspaceInvitation },
    { provide: WorkspaceRepository, useValue: r.workspace },
    { provide: AccountRepository, useValue: r.account },
    { provide: UserRepository, useValue: r.user },
    { provide: SessionRepository, useValue: r.session },
    { provide: ApiKeyRepository, useValue: r.apiKey },
    { provide: SystemAccountRepository, useValue: r.systemAccount },
  ];
}
