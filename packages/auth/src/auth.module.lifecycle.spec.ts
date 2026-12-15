import { MikroORM } from "@mikro-orm/core";
import { ConfigService } from "@nest-boot/config";
import { MiddlewareManager } from "@nest-boot/middleware";
import {
  RequestContext,
  RequestContextMiddleware,
} from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";

import { createTestAuthContext } from "../test/fixtures/auth-context.fixture.js";
import { MODULE_OPTIONS_TOKEN } from "./auth.constants.js";
import { AuthCoreModule } from "./auth-core.module.js";
import { AUTH_TOKEN } from "./core/constants/auth.constants.js";
import { User } from "./core/entities/user.entity.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { AuthMiddleware } from "./core/middlewares/auth.middleware.js";
import { AuthHandlerMiddleware } from "./core/middlewares/auth-handler.middleware.js";
import { createAuthInstance } from "./core/utils/create-auth-instance.util.js";
import { resolveAuthModuleOptions } from "./core/utils/resolve-auth-module-options.util.js";

const secret =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_abcdefghijklmnopqrstuvwxyz";

/**
 * Clears environment variables read by AuthModule option resolution.
 */
function clearAuthTestEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (
      key.startsWith("AUTH_") ||
      key === "APP_NAME" ||
      key === "APP_SECRET" ||
      key === "APP_URL"
    ) {
      Reflect.deleteProperty(process.env, key);
    }
  }
}

/**
 * Returns factory wrapper resolving module options and creating a Better Auth instance.
 * @returns Factory object matching the AUTH_TOKEN provider shape.
 */
function getAuthProvider() {
  return {
    useFactory: (options?: unknown, ...rest: unknown[]) =>
      (createAuthInstance as (...params: unknown[]) => unknown)(
        resolveAuthModuleOptions(
          options as AuthModuleOptions,
          ConfigService.instance,
        ),
        ...rest,
      ),
  };
}

/**
 * Returns middleware manager and proxies that record registrations.
 * @returns Middleware manager and proxies that record registrations.
 */
function createMiddlewareManager() {
  const authProxy = {
    disableGlobalExcludeRoutes: vi.fn(),
    forRoutes: vi.fn(),
  };
  const middlewareProxy = {
    after: vi.fn(),
    before: vi.fn(),
    dependencies: vi.fn(),
    exclude: vi.fn(),
    forRoutes: vi.fn(),
  };
  authProxy.disableGlobalExcludeRoutes.mockReturnValue(authProxy);
  authProxy.forRoutes.mockReturnValue(authProxy);
  middlewareProxy.after.mockReturnValue(middlewareProxy);
  middlewareProxy.before.mockReturnValue(middlewareProxy);
  middlewareProxy.dependencies.mockReturnValue(middlewareProxy);
  middlewareProxy.exclude.mockReturnValue(middlewareProxy);
  middlewareProxy.forRoutes.mockReturnValue(middlewareProxy);
  const middlewareManager = {
    apply: vi.fn((middleware) =>
      middleware instanceof AuthHandlerMiddleware ? authProxy : middlewareProxy,
    ),
    globalExclude: vi.fn(),
  };
  return {
    authProxy,
    middlewareManager,
    middlewareProxy,
  };
}

/**
 * Returns authentication module and middleware resolved from the test container.
 * @param auth - Configured Better Auth instance.
 * @param options - Configuration for this operation.
 * @param middlewareManager - Manager that registers request middleware.
 * @param authMiddleware - Middleware that populates the request identity.
 * @returns Authentication module and middleware resolved from the test container.
 */
async function createAuthModule(
  auth: unknown,
  options: unknown,
  middlewareManager: unknown,
  authMiddleware: AuthMiddleware,
) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      AuthCoreModule,
      {
        provide: AUTH_TOKEN,
        useValue: auth,
      },
      {
        provide: MODULE_OPTIONS_TOKEN,
        useValue: options,
      },
      {
        provide: MiddlewareManager,
        useValue: middlewareManager,
      },
      {
        provide: AuthMiddleware,
        useValue: authMiddleware,
      },
      AuthHandlerMiddleware,
    ],
  }).compile();
  return {
    authModule: moduleRef.get(AuthCoreModule),
    authHandlerMiddleware: moduleRef.get(AuthHandlerMiddleware),
  };
}

const {
  mockBetterAuth,
  mockGenericOAuth,
  mockMikroOrmAdapter,
  mockToNodeHandler,
} = vi.hoisted(() => ({
  mockBetterAuth: vi.fn((options) => ({
    api: {},
    options,
  })),
  mockGenericOAuth: vi.fn((options) => ({
    options,
    type: "generic-oauth",
  })),
  mockMikroOrmAdapter: vi.fn((options) => ({
    options,
    type: "mikro-orm-adapter",
  })),
  mockToNodeHandler: vi.fn((auth) => ({
    auth,
    type: "node-handler",
  })),
}));

vi.mock("better-auth", async (importOriginal) => ({
  betterAuth: mockBetterAuth,
  getBaseURL: (await importOriginal<typeof import("better-auth")>()).getBaseURL,
}));

vi.mock("better-auth/node", () => ({
  toNodeHandler: mockToNodeHandler,
}));

vi.mock("better-auth/plugins", () => ({
  genericOAuth: mockGenericOAuth,
}));

vi.mock("./core/adapters/utils/mikro-orm-adapter.util.js", () => ({
  mikroOrmAdapter: mockMikroOrmAdapter,
}));

describe("AuthModule lifecycle", () => {
  beforeEach(() => {
    mockBetterAuth.mockClear();
    mockGenericOAuth.mockClear();
    mockMikroOrmAdapter.mockClear();
    mockToNodeHandler.mockClear();
    clearAuthTestEnv();
  });

  it("should coordinate Better Auth user deletion through one transaction", async () => {
    const beforeDelete = vi.fn();
    const deleteUser = vi.fn();
    const authProvider = getAuthProvider();
    const user = { id: "user-1" };
    const request = new Request("https://app.example.com/api/auth/delete-user");
    authProvider.useFactory(
      {
        features: { workspace: true },
        secret,
        user: {
          deleteUser: { beforeDelete, enabled: true },
        },
      },
      {
        em: {
          getContext: vi.fn().mockReturnThis(),
          getSessionContext: vi.fn(),
        },
      },
      {},
      {},
      { deleteUser },
      createTestAuthContext(
        {
          em: {
            getContext: vi.fn().mockReturnThis(),
            getSessionContext: vi.fn(),
          },
        }?.em,
        {
          features: { workspace: true },
          secret,
          user: {
            deleteUser: { beforeDelete, enabled: true },
          },
        },
      ),
    );
    await mockBetterAuth.mock.calls[0]?.[0].user.deleteUser.beforeDelete(
      user,
      request,
    );
    expect(deleteUser).toHaveBeenCalledWith("user-1", expect.any(Function));
    const lifecycle = deleteUser.mock.calls[0]?.[1];
    await lifecycle();
    expect(beforeDelete).toHaveBeenCalledWith(user, request);
  });
  it.each(["current", "other", "failure"] as const)(
    "publishes a committed deletion to the request identity (%s)",
    async (state) => {
      const actor = Object.assign(new User(), { id: "actor" });
      const deleteUser = vi.fn().mockResolvedValue(actor);
      if (state === "failure") {
        deleteUser.mockRejectedValue(new Error("Commit failed"));
      }
      getAuthProvider().useFactory(
        {
          features: { workspace: true },
          secret,
          user: { deleteUser: { enabled: true } },
        },
        {
          em: {
            getContext: vi.fn().mockReturnThis(),
            getSessionContext: vi.fn(),
          },
        },
        {},
        {},
        { deleteUser },
        createTestAuthContext(
          {
            em: {
              getContext: vi.fn().mockReturnThis(),
              getSessionContext: vi.fn(),
            },
          }?.em,
          {
            features: { workspace: true },
            secret,
            user: { deleteUser: { enabled: true } },
          },
        ),
      );
      const hook =
        mockBetterAuth.mock.calls[0]?.[0].user.deleteUser.beforeDelete;
      await RequestContext.run(
        async () => {
          RequestContext.set(User, actor);
          const operation = hook(
            { id: state === "other" ? "other" : actor.id },
            new Request("https://example.com/delete"),
          );
          if (state === "failure") {
            await expect(operation).rejects.toThrow("Commit failed");
          } else {
            await operation;
          }
          expect(RequestContext.get(User)).toBe(
            state === "current" ? undefined : actor,
          );
        },
        { type: "test" },
      );
    },
  );
  it("should send verification emails through the injected mailer", async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { features: { workspace: true }, secret },
      {
        em: {
          getContext: vi.fn().mockReturnThis(),
          getSessionContext: vi.fn(),
        },
      },
      { sendMail },
      undefined,
      undefined,
      createTestAuthContext(
        {
          em: {
            getContext: vi.fn().mockReturnThis(),
            getSessionContext: vi.fn(),
          },
        }?.em,
        { features: { workspace: true }, secret },
      ),
    );
    await mockBetterAuth.mock.calls[0]?.[0].emailVerification.sendVerificationEmail(
      {
        token: "verification-token",
        url: "https://app.example.com/verify-email",
        user: {
          email: "user@example.com",
        },
      },
      undefined,
    );
    expect(sendMail).toHaveBeenCalledWith({
      subject: "Verify your email address",
      text: "Click the link to verify your email: https://app.example.com/verify-email",
      to: "user@example.com",
    });
  });
  it("should not pass Nest module extensions to better-auth", () => {
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        features: { workspace: true },
        buildAbility: vi.fn(),
        apiKey: {
          user: {
            allowedPermissions: ["user:read"],
            defaultPermissions: [],
          },
          workspace: {
            allowedPermissions: [],
            defaultPermissions: [],
          },
        },
        entities: {},
        middleware: { excludeRoutes: ["/public"] },
        secondaryStorage: { get: vi.fn() },
        secret,
        unexpectedOption: "must-not-pass-through",
        user: {},
        workspace: { sendWorkspaceInvitationEmail: vi.fn() },
      },
      {
        em: {
          getContext: vi.fn().mockReturnThis(),
          getSessionContext: vi.fn(),
        },
      },
      undefined,
      undefined,
      undefined,
      createTestAuthContext(
        {
          em: {
            getContext: vi.fn().mockReturnThis(),
            getSessionContext: vi.fn(),
          },
        }?.em,
        {
          features: { workspace: true },
          buildAbility: vi.fn(),
          apiKey: {
            user: {
              allowedPermissions: ["user:read"],
              defaultPermissions: [],
            },
            workspace: {
              allowedPermissions: [],
              defaultPermissions: [],
            },
          },
          entities: {},
          middleware: { excludeRoutes: ["/public"] },
          secondaryStorage: { get: vi.fn() },
          secret,
          unexpectedOption: "must-not-pass-through",
          user: {},
          workspace: { sendWorkspaceInvitationEmail: vi.fn() },
        },
      ),
    );
    expect(mockBetterAuth.mock.calls[0]?.[0]?.user).toEqual({
      additionalFields: {
        timezone: expect.objectContaining({ defaultValue: "UTC" }),
        language: expect.objectContaining({ defaultValue: "en" }),
      },
    });
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("entities");
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("apiKey");
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("middleware");
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty(
      "secondaryStorage",
    );
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("workspace");
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty(
      "unexpectedOption",
    );
  });
  it("should enable email auth by default when AUTH_EMAIL_ENABLED is unset", () => {
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { features: { workspace: true }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: true },
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        emailAndPassword: {
          disableSignUp: false,
          enabled: true,
          maxPasswordLength: 128,
          minPasswordLength: 8,
          password: {
            hash: expect.any(Function),
            verify: expect.any(Function),
          },
          requireEmailVerification: true,
          sendResetPassword: expect.any(Function),
        },
      }),
    );
  });
  it("should merge email auth options without dropping email signup disable env flags", () => {
    process.env.AUTH_EMAIL_DISABLE_SIGN_UP = "true";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        features: { workspace: true },
        emailAndPassword: {
          enabled: true,
          maxPasswordLength: 128,
        },
        secret,
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: true },
        emailAndPassword: {
          enabled: true,
          maxPasswordLength: 128,
        },
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        emailAndPassword: {
          disableSignUp: true,
          enabled: true,
          maxPasswordLength: 128,
          minPasswordLength: 8,
          password: {
            hash: expect.any(Function),
            verify: expect.any(Function),
          },
          requireEmailVerification: true,
          sendResetPassword: expect.any(Function),
        },
      }),
    );
  });
  it("validates the secret before initializing Better Auth", () => {
    const authProvider = getAuthProvider();
    const orm = { em: {} } as unknown as MikroORM;

    expect(() =>
      authProvider.useFactory(
        { features: { workspace: true }, secret: "short" },
        orm,
        undefined,
        undefined,
        undefined,
        createTestAuthContext(orm?.em, {
          features: { workspace: true },
          secret: "short",
        }),
      ),
    ).toThrow("Auth secret must be at least 32 characters long");
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
  it("should register auth handler and auth middleware routes", async () => {
    const auth = {
      api: {},
    };
    const authMiddleware = {} as AuthMiddleware;
    Object.setPrototypeOf(authMiddleware, AuthMiddleware.prototype);
    const { authProxy, middlewareManager, middlewareProxy } =
      createMiddlewareManager();
    const { authHandlerMiddleware } = await createAuthModule(
      auth,
      {
        basePath: "/auth",
        middleware: {
          excludeRoutes: ["/public"],
          includeRoutes: ["/private"],
        },
      },
      middlewareManager,
      authMiddleware,
    );
    expect(middlewareManager.globalExclude).toHaveBeenCalledWith("/auth");
    expect(mockToNodeHandler).toHaveBeenCalledWith(auth);
    expect(middlewareManager.apply).toHaveBeenCalledWith(authHandlerMiddleware);
    expect(authProxy.disableGlobalExcludeRoutes).toHaveBeenCalledTimes(1);
    expect(authProxy.forRoutes).toHaveBeenCalledWith("/auth");
    expect(middlewareManager.apply).toHaveBeenCalledWith(authMiddleware);
    expect(middlewareProxy.dependencies).toHaveBeenCalledWith(
      RequestContextMiddleware,
    );
    expect(middlewareProxy.before).not.toHaveBeenCalled();
    expect(middlewareProxy.after).not.toHaveBeenCalled();
    expect(middlewareProxy.exclude).toHaveBeenCalledWith("/public");
    expect(middlewareProxy.forRoutes).toHaveBeenCalledWith("/private");
  });
  it("should use defaults and always register auth middleware on all routes", async () => {
    const auth = {
      api: {},
    };
    const authMiddleware = {} as AuthMiddleware;
    Object.setPrototypeOf(authMiddleware, AuthMiddleware.prototype);
    const { authProxy, middlewareManager, middlewareProxy } =
      createMiddlewareManager();
    await createAuthModule(auth, {}, middlewareManager, authMiddleware);
    const [route] = middlewareManager.globalExclude.mock.calls[0] as [
      { resolvePath(): string },
    ];
    expect(route.resolvePath()).toBe("/api/auth");
    expect(authProxy.forRoutes).toHaveBeenCalledWith(route);
    expect(middlewareProxy.dependencies).toHaveBeenCalledWith(
      RequestContextMiddleware,
    );
    expect(middlewareProxy.forRoutes).toHaveBeenCalledWith("/{*path}");
  });
});
