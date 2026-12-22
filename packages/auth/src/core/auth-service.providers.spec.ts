import { EntityManager } from "@mikro-orm/core";
import { HashService } from "@nest-boot/hash";
import { RequestContext } from "@nest-boot/request-context";
import type { Type } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

import { withAuthTestFeatures } from "../../test/fixtures/enabled-auth-features.fixture.js";
import { testRepositoryProviders } from "../../test/fixtures/repositories.fixture.js";
import {
  createTestWorkspace,
  createTestWorkspaceMember,
  createWorkspaceServices,
} from "../../test/fixtures/workspace-service.fixture.js";
import { adminProviders } from "../admin/admin.providers.js";
import { AdminUserService } from "../admin/services/admin-user.service.js";
import { UserApiKey } from "../api-key/entities/user-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../api-key/services/api-key-authentication.service.js";
import { MODULE_OPTIONS_TOKEN } from "../auth.constants.js";
import { AuthAbility } from "../common/auth.ability.js";
import { Workspace } from "../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../workspace/entities/workspace-member.entity.js";
import { WorkspaceService } from "../workspace/services/workspace.service.js";
import { authServiceProviders } from "./auth-service.providers.js";
import { AUTH_TOKEN, SELECTED_WORKSPACE } from "./constants/auth.constants.js";
import { Session } from "./entities/session.entity.js";
import { User } from "./entities/user.entity.js";
import type { AuthModuleOptions } from "./interfaces/auth-module-options.interface.js";
import { AuthContextService } from "./services/auth-context.service.js";
import { UserDeletionService } from "./services/user-deletion.service.js";

const modules: TestingModule[] = [];

describe("auth service execution boundaries", () => {
  afterEach(async () => {
    while (modules.length > 0) {
      await modules.pop()?.close();
    }
  });
  it("isolates credential lookup and preserves the caller's database scope", async () => {
    const { em } = createWorkspaceServices();
    const { em: isolated } = createWorkspaceServices();
    Object.assign(isolated, { clearSessionContext: vi.fn() });
    em.fork.mockReturnValueOnce(isolated);
    const session = {
      role: "authenticated",
      variables: { "app.auth.user.id": "user-1" },
    };
    em.getSessionContext.mockReturnValue(session);
    const user = Object.assign(new User(), { id: "user-1" });
    const apiKey = Object.assign(new UserApiKey(), {
      id: "key-1",
      user,
      revokedAt: null,
    });
    isolated.findOne.mockResolvedValueOnce(apiKey).mockResolvedValueOnce(user);
    const type = ApiKeyAuthenticationService;
    const service = await createProvider(
      type,
      em,
      withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
    );
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        await expect(service.validate("credential")).resolves.toMatchObject({
          apiKey: { id: apiKey.id, user },
          user,
        });
        expect(isolated.clearSessionContext).toHaveBeenCalledOnce();
        expect(isolated.findOne).toHaveBeenCalledTimes(2);
        expect(isolated.nativeUpdate).toHaveBeenCalledOnce();
        expect(em.nativeUpdate).not.toHaveBeenCalled();
        expect(em.findOne).not.toHaveBeenCalled();
        expect(RequestContext.get(EntityManager)).toBe(em);
        expect(em.getSessionContext()).toBe(session);
        expect(em.setSessionContext).not.toHaveBeenCalled();
      },
      { type: "test" },
    );
  });

  it.each(["missing", "banned", "failure"] as const)(
    "publishes terminal impersonation revocation to the parent request (%s)",
    async (state) => {
      const { em } = createWorkspaceServices();
      const { em: isolated } = createWorkspaceServices();
      Object.assign(isolated, { clearSessionContext: vi.fn() });
      const { em: anonymous } = createWorkspaceServices();
      em.fork.mockReturnValueOnce(isolated).mockReturnValue(anonymous);
      em.getSessionContext.mockReturnValue({
        role: "authenticated",
        variables: {
          "app.auth.user.id": "target",
          "app.auth.workspace.id": "workspace-1",
          "app.selected.workspace.id": "workspace-1",
        },
      });
      const user = Object.assign(new User(), { id: "target" });
      const administrator = Object.assign(new User(), {
        id: "admin",
        banned: true,
      });
      const session = Object.assign(new Session(), {
        user,
        impersonatedBy: administrator,
      });
      isolated.findOne.mockResolvedValue(
        state === "missing" ? null : administrator,
      );
      if (state === "failure") {
        isolated.flush.mockRejectedValueOnce(new Error("Commit failed"));
      }
      const type = AdminUserService;
      const service = await createProvider(type, em, {
        features: { admin: { enabled: true } },
      });
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          RequestContext.set(User, user);
          RequestContext.set(Session, session);
          RequestContext.set(SELECTED_WORKSPACE, createTestWorkspace());
          RequestContext.set(WorkspaceMember, createTestWorkspaceMember());
          const ability = new AuthAbility([
            { action: "update", subject: User },
          ]);
          RequestContext.set(AuthAbility, ability);
          const result = service.stopImpersonating(session);
          if (state === "missing") {
            await expect(result).resolves.toBeNull();
          } else {
            await expect(result).rejects.toThrow(
              state === "banned"
                ? "Banned administrators cannot restore their session"
                : "Commit failed",
            );
          }
          expect(RequestContext.get(EntityManager)).toBe(
            state === "failure" ? em : anonymous,
          );
          if (state === "failure") {
            expect(RequestContext.get(User)).toBe(user);
            expect(RequestContext.get(Session)).toBe(session);
            expect(RequestContext.get(AuthAbility)).toBe(ability);
            expect(em.setSessionContext).not.toHaveBeenCalled();
          } else {
            for (const token of [User, Session, WorkspaceMember]) {
              expect(RequestContext.get(token)).toBeUndefined();
            }
            expect(RequestContext.get(AuthAbility)).toBeUndefined();
            expect(em.fork).toHaveBeenLastCalledWith({
              useContext: true,
              session: {
                role: "anonymous",
                variables: {
                  "app.auth.user.id": "",
                  "app.auth.workspace.id": "",
                  "app.selected.workspace.id":
                    RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)
                      ?.id,
                  "app.auth.workspace_member.id": "",
                },
              },
            });
          }
        },
        { type: "test" },
      );
    },
  );

  it.each([false, true])(
    "keeps deletion on the request manager and clears authorization only after commit (failure=%s)",
    async (failure) => {
      const { em } = createWorkspaceServices();
      em.getSessionContext.mockReturnValue({
        role: "authenticated",
        variables: { "app.auth.workspace.id": "workspace-1" },
      });
      const workspace = createTestWorkspace();
      em.findOne.mockResolvedValue(workspace);
      const member = createTestWorkspaceMember();
      const ability = new AuthAbility([
        { action: "delete", subject: Workspace },
      ]);
      if (failure) {
        em.transactional.mockRejectedValueOnce(new Error("Commit failed"));
      }
      const { em: next } = createWorkspaceServices();
      em.fork.mockReturnValue(next);
      const type = WorkspaceService;
      const service = await createProvider(type, em, {
        features: { workspace: { enabled: true } },
      });
      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, em);
          RequestContext.set(WorkspaceMember, member);
          RequestContext.set(SELECTED_WORKSPACE, workspace);
          RequestContext.set(AuthAbility, ability);
          const result = service.deleteWorkspace(workspace);
          if (failure) {
            await expect(result).rejects.toThrow("Commit failed");
          } else {
            await expect(result).resolves.toBe(workspace);
          }
          expect(RequestContext.get(EntityManager)).toBe(failure ? em : next);
          expect(em.fork).toHaveBeenCalledTimes(failure ? 0 : 1);
          expect(RequestContext.get(WorkspaceMember)).toBe(
            failure ? member : undefined,
          );
          expect(RequestContext.get<Workspace>(SELECTED_WORKSPACE)).toBe(
            failure ? workspace : undefined,
          );
          expect(
            RequestContext.get(AuthAbility)?.can("delete", Workspace),
          ).toBe(failure);
          if (failure) {
            expect(em.setSessionContext).not.toHaveBeenCalled();
          } else {
            expect(em.fork).toHaveBeenCalledWith({
              useContext: true,
              session: expect.objectContaining({
                variables: expect.objectContaining({
                  "app.auth.workspace.id": "",
                }),
              }),
            });
          }
        },
        { type: "test" },
      );
    },
  );
});

/**
 *
 * @param type - Nest provider token to resolve.
 * @param em - Entity manager for this persistence boundary.
 * @param options - Authentication module configuration.
 * @returns Result of the requested operation.
 */
async function createProvider<T>(
  type: Type<T>,
  em: EntityManager,
  options: AuthModuleOptions,
): Promise<T> {
  const module = await Test.createTestingModule({
    providers: [
      ...testRepositoryProviders(em),
      ...authServiceProviders,
      ...adminProviders,
      AuthContextService,
      { provide: EntityManager, useValue: em },
      { provide: MODULE_OPTIONS_TOKEN, useValue: options },
      { provide: AUTH_TOKEN, useValue: {} },
      { provide: HashService, useValue: {} },
      { provide: UserDeletionService, useValue: {} },
    ],
  }).compile();
  modules.push(module);
  return await module.get(type);
}
