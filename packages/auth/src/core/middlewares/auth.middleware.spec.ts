import { EntityManager } from "@mikro-orm/core";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import { BadRequestException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { NextFunction, Request } from "express";
import type { Mock } from "vitest";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositoryProviders } from "../../../test/fixtures/repositories.fixture.js";
import { mockRlsContext } from "../../../test/mock-rls-context.js";
import { SystemApiKey } from "../../api-key/dtos/system-api-key.object.js";
import { UserApiKey } from "../../api-key/dtos/user-api-key.object.js";
import { WorkspaceApiKey } from "../../api-key/dtos/workspace-api-key.object.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { SystemApiKeyEntity } from "../../api-key/entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../../api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../api-key/entities/workspace-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { MODULE_OPTIONS_TOKEN } from "../../auth.constants.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SELECTED_WORKSPACE } from "../constants/auth.constants.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { AuthContextService } from "../services/auth-context.service.js";
import { SessionService } from "../services/session.service.js";
import { AuthMiddleware } from "./auth.middleware.js";

/**
 * Returns test middleware and its mocked dependencies.
 * @param getCurrentAuthenticatedSession - Mock for resolving the authenticated session.
 * @param findOne - Mock for the entity lookup.
 * @param validate - Mock for API key authentication.
 * @param options - Authentication module configuration.
 * @returns Test middleware and its mocked dependencies.
 */
async function createMiddleware(
  getCurrentAuthenticatedSession: Mock,
  findOne: Mock,
  validate = vi.fn(),
  options: Partial<AuthModuleOptions> = {
    features: { workspace: { enabled: true } },
  },
) {
  const sessionService = {
    getCurrentAuthenticatedSession,
  } as unknown as SessionService;
  const em = {
    getContext: vi.fn().mockReturnThis(),
    getSessionContext: vi.fn(),
    getTransactionContext: vi.fn(),
    clear: vi.fn(),
    setSessionContext: vi.fn(),
    isInTransaction: vi.fn(),
    fork: vi.fn(),
    findOne,
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      ...testRepositoryProviders(em),
      AuthMiddleware,
      AuthContextService,
      {
        provide: MODULE_OPTIONS_TOKEN,
        useValue: withAuthTestFeatures({
          ...options,
          features: { workspace: { enabled: true }, ...options.features },
        }),
      },
      {
        provide: SessionService,
        useValue: sessionService,
      },
      {
        provide: ApiKeyAuthenticationService,
        useValue: { validate },
      },
      {
        provide: EntityManager,
        useValue: em,
      },
    ],
  }).compile();
  return {
    em,
    middleware: moduleRef.get(AuthMiddleware),
    validate,
  };
}

/**
 * Returns result of the callback within the request context.
 * @param request - HTTP request to expose through the test context.
 * @param callback - Work to execute in the supplied context.
 * @returns Result of the callback within the request context.
 */
async function runInRequestContext<T>(
  request: Request,
  callback: () => Promise<T>,
): Promise<T> {
  const context = new RequestContext({ type: "http" });
  context.set(REQUEST, request);
  return await RequestContext.run(callback, context);
}

describe("AuthMiddleware", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("validates selectors only when enabled and preserves header precedence", async () => {
    const findOne = vi.fn();
    const { middleware } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      findOne,
      vi.fn(),
      { features: { workspace: { enabled: false } } },
    );
    const request = {
      headers: {
        "x-workspace": "invalid",
        cookie: "workspace=also-invalid",
      },
    } as unknown as Request;
    const next = vi.fn();
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, next);
      expect(RequestContext.get<Workspace>(SELECTED_WORKSPACE)).toBeUndefined();
    });
    expect(next).toHaveBeenCalledExactlyOnceWith();
    expect(findOne).not.toHaveBeenCalled();
    const { middleware: enabled } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      findOne,
    );
    for (const header of [
      [],
      ["00000000-0000-4000-8000-000000000101", "102"],
      "9223372036854775808",
      "invalid/slug",
    ]) {
      const invalid = {
        headers: {
          "x-workspace": header,
          cookie: "workspace=00000000-0000-4000-8000-000000000101",
        },
      } as unknown as Request;
      await runInRequestContext(invalid, async () => {
        const next = vi.fn();
        await enabled.use(invalid, {} as never, next);
        expect(next).toHaveBeenCalledExactlyOnceWith(
          expect.any(BadRequestException),
        );
      });
    }
    const empty = {
      headers: {
        "x-workspace": "",
        cookie: "workspace=00000000-0000-4000-8000-000000000101",
      },
    } as unknown as Request;
    await runInRequestContext(empty, async () => {
      const next = vi.fn();
      await enabled.use(empty, {} as never, next);
      expect(RequestContext.get<Workspace>(SELECTED_WORKSPACE)).toBeUndefined();
      expect(next).toHaveBeenCalledExactlyOnceWith();
    });
    expect(findOne).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "preserves a system credential's selected workspace without a member (selected: %s)",
    async (selected) => {
      const workspace = selected ? persistedEntity(new Workspace()) : null;
      const account = Object.assign(persistedEntity(new SystemAccount()), {
        permissions: ["workspace:read-any"],
      });
      const apiKey = Object.assign(
        new SystemApiKey(persistedEntity(new SystemApiKeyEntity())),
        {
          owner: { id: account.id, unwrap: () => account },
          permissions: ["workspace:read-any"],
        },
      );
      const findOne = vi.fn().mockResolvedValue(workspace);
      const { middleware, em } = await createMiddleware(
        vi.fn().mockResolvedValue(null),
        findOne,
        vi.fn().mockResolvedValue({
          apiKey,
          ownerType: "system_account",
          systemAccount: account,
        }),
      );
      const next = vi.fn();
      const request = {
        headers: {
          authorization: "Bearer sys-key",
          ...(workspace ? { "x-workspace": workspace.id } : {}),
        },
      } as unknown as Request;
      await runInRequestContext(request, async () => {
        await middleware.use(request, {} as never, next);
        expect(next).toHaveBeenCalledExactlyOnceWith();
        expect(RequestContext.get<Workspace>(SELECTED_WORKSPACE)).toBe(
          workspace ?? undefined,
        );
        expect(RequestContext.get(User)).toBeUndefined();
        expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
        expect(em.setSessionContext).toHaveBeenCalledWith({
          role: "authenticated",
          variables: {
            "app.auth.user.id": "",
            "app.auth.workspace_member.id": "",
            "app.auth.workspace.id": workspace?.id ?? "",
            "app.selected.workspace.id": workspace?.id ?? "",
          },
        });
      });
      expect(findOne).toHaveBeenCalledTimes(selected ? 1 : 0);
    },
  );

  it.each([false, true])(
    "preserves case in RLS grants and API-key intersections (key: %s)",
    async (useKey) => {
      const user = Object.assign(persistedEntity(new User()), {
        id: "user-1",
        roles: ["editor"],
        permissions: ["User:read", "user:read"],
      });
      const workspace = Object.assign(persistedEntity(new Workspace()), {
        id: "00000000-0000-4000-8000-000000000101",
      });
      const member = Object.assign(persistedEntity(new WorkspaceMember()), {
        user,
        workspace,
        roles: ["manager"],
        permissions: ["Workspace:update", "workspace:update"],
      });
      const apiKey = Object.assign(
        new UserApiKey(persistedEntity(new UserApiKeyEntity())),
        {
          user,
          permissions: ["user:read", "Workspace:UPDATE"],
        },
      );
      const { middleware, em } = await createMiddleware(
        vi
          .fn()
          .mockResolvedValue(
            useKey ? null : { user, session: persistedEntity(new Session()) },
          ),
        vi.fn().mockResolvedValueOnce(workspace).mockResolvedValueOnce(member),
        vi.fn().mockResolvedValue({ apiKey, user, ownerType: "user" }),
        {
          features: {
            workspace: {
              enabled: true,
              roles: { manager: ["Workspace:UPDATE"] },
            },
            user: { roles: { editor: ["User:READ"] } },
          },
        },
      );
      const request = {
        headers: {
          "x-workspace": workspace.id,
          ...(useKey ? { authorization: "Bearer sk-key" } : {}),
        },
      } as unknown as Request;
      const next = vi.fn();
      await runInRequestContext(request, () =>
        middleware.use(request, {} as never, next),
      );
      expect(next).toHaveBeenCalledExactlyOnceWith();
      expect(em.setSessionContext).toHaveBeenCalledWith({
        role: "authenticated",
        variables: {
          "app.auth.user.id": user.id,
          "app.auth.workspace.id": workspace.id,
          "app.selected.workspace.id": workspace.id,
          "app.auth.workspace_member.id": member.id,
        },
      });
    },
  );

  it.each([
    ["anonymous", false],
    ["session", true],
    ["session", false],
    ["user-key", true],
    ["user-key", false],
    ["member-key", true],
  ] as const)(
    "stages only identities for %s (membership: %s)",
    async (kind, hasWorkspaceMember) => {
      const user = Object.assign(persistedEntity(new User()), {
        id: "user-1",
        roles: ["editor"],
        permissions: ["user:read", "user:delete"],
      });
      const workspace = Object.assign(persistedEntity(new Workspace()), {
        id: "00000000-0000-4000-8000-000000000101",
      });
      const member = Object.assign(persistedEntity(new WorkspaceMember()), {
        roles: ["manager"],
        permissions: ["workspace-member:invite", "workspace:update"],
        type: kind === "member-key" ? "SERVICE_ACCOUNT" : "USER",
        user: kind === "member-key" ? null : user,
        workspace,
      });
      const apiKey = Object.assign(
        kind === "member-key"
          ? new WorkspaceApiKey(persistedEntity(new WorkspaceApiKeyEntity()))
          : new UserApiKey(persistedEntity(new UserApiKeyEntity())),
        {
          user: kind === "member-key" ? null : user,
          member: kind === "member-key" ? member : null,
          permissions:
            kind === "member-key"
              ? ["workspace:update"]
              : ["user:read", "workspace:update", "session:read"],
        },
      );
      const { middleware, em } = await createMiddleware(
        vi
          .fn()
          .mockResolvedValue(
            kind === "session"
              ? { user, session: persistedEntity(new Session()) }
              : null,
          ),
        vi
          .fn()
          .mockResolvedValueOnce(workspace)
          .mockResolvedValueOnce(hasWorkspaceMember ? member : null),
        vi.fn().mockResolvedValue({
          apiKey,
          user: kind === "member-key" ? null : user,
          member: kind === "member-key" ? member : null,
          workspace,
          ownerType: kind === "member-key" ? "workspace_member" : "user",
        }),
        {
          features: {
            workspace: {
              enabled: true,
              roles: { manager: ["workspace-member:read", "workspace:update"] },
            },
            user: {
              roles: { editor: ["user:read", "user:update"] },
            },
          },
        },
      );
      const request = {
        headers: {
          "x-workspace": workspace.id,
          ...(kind.endsWith("key") ? { authorization: "Bearer sk-key" } : {}),
        },
      } as unknown as Request;
      const next = vi.fn();
      await runInRequestContext(request, () =>
        middleware.use(request, {} as never, next),
      );
      expect(next).toHaveBeenCalledExactlyOnceWith();
      expect(em.setSessionContext).toHaveBeenCalledExactlyOnceWith({
        role: kind === "anonymous" ? "anonymous" : "authenticated",
        variables: {
          "app.auth.user.id":
            kind === "session" || kind === "user-key" ? user.id : "",
          "app.auth.workspace.id":
            kind !== "anonymous" &&
            (kind === "member-key" || hasWorkspaceMember)
              ? workspace.id
              : "",
          "app.selected.workspace.id": workspace.id,
          "app.auth.workspace_member.id":
            kind !== "anonymous" &&
            (kind === "member-key" || hasWorkspaceMember)
              ? member.id
              : "",
        },
      });
    },
  );

  it.each([
    ["anonymous", false, false, "00000000-0000-4000-8000-000000000101"],
    ["session", true, true, "00000000-0000-4000-8000-000000000101"],
    ["session", true, false, "00000000-0000-4000-8000-000000000101"],
    ["user-key", true, true, "00000000-0000-4000-8000-000000000101"],
    ["user-key", true, false, "00000000-0000-4000-8000-000000000101"],
    ["member-key", false, true, "00000000-0000-4000-8000-000000000101"],
  ] as const)(
    "updates a staged session after %s authentication (user=%s, member=%s)",
    async (kind, hasUser, hasWorkspaceMember, expectedWorkspace) => {
      const user = Object.assign(persistedEntity(new User()), {
        id: "user-1",
      });
      const workspace = Object.assign(persistedEntity(new Workspace()), {
        id: "00000000-0000-4000-8000-000000000101",
      });
      const member = Object.assign(persistedEntity(new WorkspaceMember()), {
        id: "member-1",
        type: kind === "member-key" ? "SERVICE_ACCOUNT" : "USER",
        user: kind === "member-key" ? null : user,
        workspace,
      });
      const findOne = vi
        .fn()
        .mockResolvedValueOnce(workspace)
        .mockResolvedValueOnce(hasWorkspaceMember ? member : null);
      const getCurrentAuthenticatedSession = vi
        .fn()
        .mockResolvedValue(
          kind === "session"
            ? { user, session: persistedEntity(new Session()) }
            : null,
        );
      const validate = vi.fn().mockResolvedValue({
        apiKey:
          kind === "member-key"
            ? Object.assign(
                new WorkspaceApiKey(
                  persistedEntity(new WorkspaceApiKeyEntity()),
                ),
                { member },
              )
            : Object.assign(
                new UserApiKey(persistedEntity(new UserApiKeyEntity())),
                {
                  user,
                },
              ),
        ownerType: kind === "user-key" ? "user" : "workspace_member",
        user: kind === "member-key" ? null : user,
        member: kind === "member-key" ? member : null,
        workspace,
      });
      const { middleware, em } = await createMiddleware(
        getCurrentAuthenticatedSession,
        findOne,
        validate,
      );
      mockRlsContext(em);
      const request = {
        headers: {
          "x-workspace": "00000000-0000-4000-8000-000000000101",
          ...(kind.endsWith("key") ? { authorization: "Bearer sk-key" } : {}),
        },
      } as unknown as Request;
      const next = vi.fn(() => {
        expect(em.setSessionContext).toHaveBeenCalledExactlyOnceWith({
          role: kind === "anonymous" ? "anonymous" : "authenticated",
          variables: {
            "app.auth.user.id": hasUser ? "user-1" : "",
            "app.auth.workspace.id": hasWorkspaceMember
              ? expectedWorkspace
              : "",
            "app.selected.workspace.id": expectedWorkspace,
            "app.auth.workspace_member.id": hasWorkspaceMember ? member.id : "",
          },
        });
      });
      await runInRequestContext(request, () =>
        middleware.use(request, {} as never, next),
      );
      expect(next).toHaveBeenCalledExactlyOnceWith();
      if (hasUser) {
        expect(
          vi.mocked(em.setSessionContext).mock.invocationCallOrder[0],
        ).toBeGreaterThan(findOne.mock.invocationCallOrder[1]);
      }
    },
  );

  it("stages a database session even when the application did not configure one", async () => {
    const { middleware, em } = await createMiddleware(
      vi.fn().mockResolvedValue({
        user: persistedEntity(new User()),
        session: persistedEntity(new Session()),
      }),
      vi.fn(),
    );
    const request = { headers: {} } as Request;
    const next = vi.fn();
    await runInRequestContext(request, () =>
      middleware.use(request, {} as never, next),
    );
    expect(em.setSessionContext).toHaveBeenCalledWith({
      role: "authenticated",
      variables: {
        "app.auth.user.id": expect.any(String),
        "app.auth.workspace.id": "",
        "app.selected.workspace.id": "",
        "app.auth.workspace_member.id": "",
      },
    });
    expect(next).toHaveBeenCalledExactlyOnceWith();
  });

  it("clears the selected workspace variable when no workspace resolves", async () => {
    const { middleware, em } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      vi.fn().mockResolvedValue(null),
    );
    mockRlsContext(em);
    const request = {
      headers: { "x-workspace": "00000000-0000-4000-8000-999999999999" },
    } as unknown as Request;
    await runInRequestContext(request, () =>
      middleware.use(request, {} as never, vi.fn()),
    );
    expect(em.setSessionContext).toHaveBeenCalledWith({
      role: "anonymous",
      variables: {
        "app.auth.user.id": "",
        "app.auth.workspace.id": "",
        "app.selected.workspace.id": "",
        "app.auth.workspace_member.id": "",
      },
    });
  });

  it("forwards session staging errors without running the handler", async () => {
    const { middleware, em } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      vi.fn(),
    );
    mockRlsContext(em);
    const error = new Error("session cannot change during a transaction");
    vi.mocked(em.setSessionContext).mockImplementation(() => {
      throw error;
    });
    const request = { headers: {} } as Request;
    const next = vi.fn();
    await runInRequestContext(request, () =>
      middleware.use(request, {} as never, next),
    );
    expect(next).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("should continue without context when no session is returned", async () => {
    const getCurrentAuthenticatedSession = vi.fn().mockResolvedValue(null);
    const findOne = vi.fn();
    const next = vi.fn() as NextFunction;
    const { middleware } = await createMiddleware(
      getCurrentAuthenticatedSession,
      findOne,
    );
    const request = {
      headers: {
        "x-empty": undefined,
        "x-test": ["a", "b"],
      },
    } as unknown as Request;
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, next);
    });
    expect(getCurrentAuthenticatedSession).toHaveBeenCalledWith();
    expect(findOne).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("should store authenticated user and session in request context", async () => {
    const user = { id: "user-1" };
    const session = { token: "session-token" };
    const getCurrentAuthenticatedSession = vi.fn().mockResolvedValue({
      session,
      user,
    });
    const findOne = vi.fn();
    const requestContextSet = vi.spyOn(RequestContext, "set");
    const next = vi.fn() as NextFunction;
    const { middleware } = await createMiddleware(
      getCurrentAuthenticatedSession,
      findOne,
    );
    const request = {
      headers: {
        authorization: "Bearer token",
      },
    } as unknown as Request;
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, next);
      expect(RequestContext.get(User)).toBe(user);
      expect(RequestContext.get(Session)).toBe(session);
    });
    expect(findOne).not.toHaveBeenCalled();
    expect(requestContextSet).toHaveBeenCalledWith(User, user);
    expect(requestContextSet).toHaveBeenCalledWith(Session, session);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("gives a valid session precedence over a Bearer API key", async () => {
    const user = Object.assign(persistedEntity(new User()), {
      id: "user-1",
    });
    const session = Object.assign(persistedEntity(new Session()), {
      token: "session-token",
    });
    const getCurrentAuthenticatedSession = vi
      .fn()
      .mockResolvedValue({ session, user });
    const findOne = vi.fn();
    const validate = vi.fn();
    const { middleware } = await createMiddleware(
      getCurrentAuthenticatedSession,
      findOne,
      validate,
    );
    const request = {
      headers: { authorization: "Bearer sk-key" },
    } as Request;
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, vi.fn());
    });
    expect(validate).not.toHaveBeenCalled();
  });

  it("restores a user key and resolves membership in the selected workspace", async () => {
    const workspace = Object.assign(persistedEntity(new Workspace()), {
      id: "00000000-0000-4000-8000-000000000101",
      name: "Acme",
    });
    const user = Object.assign(persistedEntity(new User()), {
      id: "user-1",
    });
    const member = Object.assign(persistedEntity(new WorkspaceMember()), {
      id: "member-1",
      user,
      workspace,
    });
    const apiKey = { id: "key-1" };
    const findOne = vi
      .fn()
      .mockResolvedValueOnce(workspace)
      .mockResolvedValueOnce(member);
    const validate = vi.fn().mockResolvedValue({
      apiKey,
      ownerType: "user",
      user,
    });
    const { middleware } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      findOne,
      validate,
    );
    const set = vi.spyOn(RequestContext, "set");
    const request = {
      headers: {
        authorization: "Bearer sk-key",
        "x-workspace": "00000000-0000-4000-8000-000000000101",
      },
    } as unknown as Request;
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, vi.fn());
      expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
        workspace,
      );
      expect(RequestContext.get(ApiKey)).toBe(apiKey);
      expect(RequestContext.get(User)).toBe(user);
      expect(RequestContext.get(WorkspaceMember)).toBe(member);
    });
    expect(validate).toHaveBeenCalledWith("sk-key");
    expect(set).toHaveBeenCalledWith(SELECTED_WORKSPACE, workspace);
    expect(set).toHaveBeenCalledWith(ApiKey, apiKey);
    expect(set).toHaveBeenCalledWith(User, user);
    expect(findOne).toHaveBeenLastCalledWith(
      expect.any(Function),
      {
        status: "ACTIVE",
        user,
        workspace,
      },
      undefined,
    );
    expect(set).toHaveBeenCalledWith(WorkspaceMember, member);
  });

  it("does not restore a disabled membership into the auth context", async () => {
    const workspace = Object.assign(persistedEntity(new Workspace()), {
      id: "00000000-0000-4000-8000-000000000101",
    });
    const user = Object.assign(persistedEntity(new User()), {
      id: "user-1",
    });
    const findOne = vi
      .fn()
      .mockResolvedValueOnce(workspace)
      .mockResolvedValueOnce(null);
    const validate = vi.fn().mockResolvedValue({
      apiKey: { id: "key-1" },
      ownerType: "user",
      user,
    });
    const { middleware } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      findOne,
      validate,
    );
    const set = vi.spyOn(RequestContext, "set");
    const request = {
      headers: {
        authorization: "Bearer sk-key",
        "x-workspace": "00000000-0000-4000-8000-000000000101",
      },
    } as unknown as Request;
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, vi.fn());
    });
    expect(findOne).toHaveBeenLastCalledWith(
      expect.any(Function),
      {
        status: "ACTIVE",
        user,
        workspace,
      },
      undefined,
    );
    expect(set).not.toHaveBeenCalledWith(WorkspaceMember, expect.anything());
  });

  it("keeps a workspace key's authentication separate from a different selected workspace", async () => {
    const selectedWorkspace = Object.assign(persistedEntity(new Workspace()), {
      id: "00000000-0000-4000-8000-000000000101",
      name: "Selected",
    });
    const ownerWorkspace = Object.assign(persistedEntity(new Workspace()), {
      id: "102",
      name: "Owner",
    });
    const validate = vi.fn().mockResolvedValue({
      apiKey: { id: "key-1" },
      ownerType: "workspace_member",
      workspace: ownerWorkspace,
      user: null,
      member: persistedEntity(new WorkspaceMember()),
    });
    const { middleware } = await createMiddleware(
      vi.fn().mockResolvedValue(null),
      vi.fn().mockResolvedValue(selectedWorkspace),
      validate,
    );
    const next = vi.fn();
    const request = {
      headers: {
        authorization: "Bearer sk-key",
        "x-workspace": "00000000-0000-4000-8000-000000000101",
      },
    } as unknown as Request;
    await runInRequestContext(request, async () => {
      await middleware.use(request, {} as never, next);
      expect(RequestContext.get<Workspace>(SELECTED_WORKSPACE)).toBe(
        selectedWorkspace,
      );
      expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
    });
    expect(next).toHaveBeenCalledExactlyOnceWith();
  });

  it.each([
    {
      selector: "00000000-0000-4000-8000-000000000101",
      where: { id: "00000000-0000-4000-8000-000000000101" },
    },
    { selector: "acme", where: { slug: "acme" } },
  ])(
    "reads workspace $selector from the raw Cookie header",
    async ({ selector, where }) => {
      const workspace = Object.assign(persistedEntity(new Workspace()), {
        id: "00000000-0000-4000-8000-000000000101",
        name: "Acme",
        slug: "acme",
      });
      const findOne = vi.fn().mockResolvedValue(workspace);
      const { middleware } = await createMiddleware(
        vi.fn().mockResolvedValue(null),
        findOne,
      );
      const request = {
        headers: {
          cookie: `unrelated=value; workspace=${selector}`,
        },
      } as unknown as Request;
      await runInRequestContext(request, async () => {
        await middleware.use(request, {} as never, vi.fn());
        expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)).toBe(
          workspace,
        );
      });
      expect(findOne).toHaveBeenCalledWith(Workspace, where, undefined);
    },
  );
});

describe("optional workspace behavior", () => {
  it.each(["session", "user-key", "anonymous"])(
    "ignores workspace selectors and membership lookup for disabled %s authentication",
    async (kind) => {
      const user = persistedEntity(new User());
      const sessionService = {
        getCurrentAuthenticatedSession: vi
          .fn()
          .mockResolvedValue(kind === "session" ? { user, session: {} } : null),
      };
      const apiKeys = {
        validate: vi.fn().mockResolvedValue({
          ownerType: "user",
          user,
          apiKey: new UserApiKey(persistedEntity(new UserApiKeyEntity())),
        }),
      };
      const em = {
        findOne: vi.fn(),
        clear: vi.fn(),
        setSessionContext: vi.fn(),
      };
      const middleware = new AuthMiddleware(
        withAuthTestFeatures({}),
        sessionService as unknown as SessionService,
        apiKeys as unknown as ApiKeyAuthenticationService,
        createTestAuthContext(em, withAuthTestFeatures({})),
      );
      const request = {
        headers: {
          "x-workspace": "123",
          cookie: "workspace=456",
          ...(kind === "user-key"
            ? { authorization: "Bearer personal-key" }
            : {}),
        },
      } as unknown as Request;
      await RequestContext.run(
        async () => {
          RequestContext.set(REQUEST, request);
          const next = vi.fn();
          await middleware.use(request, {} as never, next);
          expect(next).toHaveBeenCalledExactlyOnceWith();
          expect(
            RequestContext.get<Workspace | null>(SELECTED_WORKSPACE),
          ).toBeFalsy();
          expect(RequestContext.get(WorkspaceMember)).toBeFalsy();
          expect(RequestContext.get(User)).toBe(
            kind === "anonymous" ? undefined : user,
          );
          expect(em.findOne).not.toHaveBeenCalled();
          expect(em.setSessionContext).toHaveBeenCalledWith(
            expect.objectContaining({
              variables: expect.objectContaining({
                "app.auth.workspace.id": "",
                "app.selected.workspace.id": "",
                "app.auth.workspace_member.id": "",
              }),
            }),
          );
        },
        { type: "test" },
      );
    },
  );
});
