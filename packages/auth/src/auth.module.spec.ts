import { MikroORM } from "@mikro-orm/core";
import { ConfigService } from "@nest-boot/config";
import { Args, Resolver } from "@nest-boot/graphql";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { MiddlewareManager } from "@nest-boot/middleware";
import {
  RequestContext,
  RequestContextMiddleware,
} from "@nest-boot/request-context";
import type { DynamicModule, OnModuleInit } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants";
import { ApplicationConfig } from "@nestjs/core";
// eslint-disable-next-line nest-boot/graphql-no-direct-nestjs-import -- Compare the public decorators with Nest's originals.
import { Args as NestArgs, Resolver as NestResolver } from "@nestjs/graphql";
import { Test } from "@nestjs/testing";

import { createTestAuthContext } from "../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../test/fixtures/enabled-auth-features.fixture.js";
import { UserApiKeyResolver } from "./api-key/resolvers/user-api-key.resolver.js";
import { WorkspaceApiKeyResolver } from "./api-key/resolvers/workspace-api-key.resolver.js";
import { WorkspaceApiKeyService } from "./api-key/services/workspace-api-key.service.js";
import { AuthModule } from "./auth.module.js";
import { MODULE_OPTIONS_TOKEN } from "./auth.module-definition.js";
import { AuthCoreModule } from "./auth-core.module.js";
import { PRE_AUTHORIZE_METADATA } from "./common/constants/pre-authorize.constants.js";
import { AuthGuard } from "./core/auth.guard.js";
import { AuthMiddleware } from "./core/auth.middleware.js";
import { AuthContext } from "./core/auth-context.js";
import { AuthHandlerMiddleware } from "./core/auth-handler.middleware.js";
import { AUTH_TOKEN } from "./core/constants/auth.constants.js";
import {
  authEntityMap,
  workspaceEntityMap,
} from "./core/constants/auth-entity-map.constants.js";
import { User as BaseUser } from "./core/entities/user.entity.js";
import { AuthResolver } from "./core/resolvers/auth.resolver.js";
import { SessionResolver } from "./core/resolvers/session.resolver.js";
import { UserResolver } from "./core/resolvers/user.resolver.js";
import { AuthService } from "./core/services/auth.service.js";
import { SessionService } from "./core/services/session.service.js";
import { UserService } from "./core/services/user.service.js";
import { UserDeletionService } from "./core/services/user-deletion.service.js";
import { Workspace as BaseWorkspace } from "./workspace/entities/workspace.entity.js";
import { WorkspaceResolver } from "./workspace/resolvers/workspace.resolver.js";
import { WorkspaceInvitationResolver } from "./workspace/resolvers/workspace-invitation.resolver.js";
import { WorkspaceMemberResolver } from "./workspace/resolvers/workspace-member.resolver.js";
import { WorkspaceService } from "./workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "./workspace/services/workspace-invitation.service.js";
import { WorkspaceMemberService } from "./workspace/services/workspace-member.service.js";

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

class Account {}

class UserApiKey {}

class WorkspaceApiKey {}

class Session {}

class User {}

class Verification {}

class Workspace {}

class WorkspaceInvitation {}

class WorkspaceMember {}

const entities = {
  account: Account,
  userApiKey: UserApiKey,
  workspaceApiKey: WorkspaceApiKey,
  session: Session,
  user: User,
  verification: Verification,
  workspace: Workspace,
  invitation: WorkspaceInvitation,
  member: WorkspaceMember,
};

/**
 * Sets the environment required to enable the OIDC test provider.
 */
function setOidcEnv() {
  process.env.AUTH_OIDC_ENABLED = "true";
  process.env.AUTH_OIDC_CLIENT_ID = "oidc-client-id";
  process.env.AUTH_OIDC_CLIENT_SECRET = "oidc-client-secret";
  process.env.AUTH_OIDC_DISCOVERY_URL =
    "https://oidc.example.com/.well-known/openid-configuration";
}

/**
 * Sets the environment required to enable the Google test provider.
 */
function setGoogleEnv() {
  process.env.AUTH_GOOGLE_ENABLED = "true";
  process.env.AUTH_GOOGLE_CLIENT_ID = "google-client-id";
  process.env.AUTH_GOOGLE_CLIENT_SECRET = "google-client-secret";
}

/**
 * Sets the environment required to enable the GitHub test provider.
 */
function setGithubEnv() {
  process.env.AUTH_GITHUB_ENABLED = "true";
  process.env.AUTH_GITHUB_CLIENT_ID = "github-client-id";
  process.env.AUTH_GITHUB_CLIENT_SECRET = "github-client-secret";
}

/**
 * Returns provider that constructs the Better Auth instance.
 * @returns Provider that constructs the Better Auth instance.
 */
function getAuthProvider() {
  const providers = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    AuthCoreModule,
  ) as any[];
  return providers.find((provider) => provider.provide === AUTH_TOKEN);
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

describe("AuthModule", () => {
  const secret =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_abcdefghijklmnopqrstuvwxyz";
  beforeEach(() => {
    mockBetterAuth.mockClear();
    mockGenericOAuth.mockClear();
    mockMikroOrmAdapter.mockClear();
    mockToNodeHandler.mockClear();
    delete process.env.APP_NAME;
    delete process.env.APP_SECRET;
    delete process.env.AUTH_SECRET;
    delete process.env.AUTH_DISABLE_SIGN_UP;
    delete process.env.AUTH_EMAIL_ENABLED;
    delete process.env.AUTH_EMAIL_DISABLE_SIGN_UP;
    delete process.env.AUTH_EMAIL_REQUIRE_VERIFICATION;
    delete process.env.AUTH_GITHUB_CLIENT_ID;
    delete process.env.AUTH_GITHUB_CLIENT_SECRET;
    delete process.env.AUTH_GITHUB_DISABLE_SIGN_UP;
    delete process.env.AUTH_GITHUB_ENABLED;
    delete process.env.AUTH_GOOGLE_CLIENT_ID;
    delete process.env.AUTH_GOOGLE_CLIENT_SECRET;
    delete process.env.AUTH_GOOGLE_DISABLE_SIGN_UP;
    delete process.env.AUTH_GOOGLE_ENABLED;
    delete process.env.AUTH_OIDC_CLIENT_ID;
    delete process.env.AUTH_OIDC_CLIENT_SECRET;
    delete process.env.AUTH_OIDC_DISCOVERY_URL;
    delete process.env.AUTH_OIDC_DISABLE_SIGN_UP;
    delete process.env.AUTH_OIDC_ENABLED;
    delete process.env.AUTH_OIDC_PROMPT;
    delete process.env.AUTH_OIDC_SCOPES;
    delete process.env.APP_URL;
    delete process.env.AUTH_URL;
  });
  it("provides and exports the combined auth guard", () => {
    const providers = Reflect.getMetadata(
      MODULE_METADATA.PROVIDERS,
      AuthCoreModule,
    ) as unknown[];
    const exports = Reflect.getMetadata(
      MODULE_METADATA.EXPORTS,
      AuthCoreModule,
    ) as unknown[];
    expect(providers).toContain(AuthGuard);
    expect(providers).toContain(AuthHandlerMiddleware);
    expect(providers).toContainEqual(UserService);
    expect(providers).toContain(UserDeletionService);
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceApiKeyService }),
    );
    expect(providers).toContain(AuthService);
    expect(providers).not.toContainEqual(
      expect.objectContaining({ name: "AccessControlService" }),
    );
    expect(providers).toContainEqual(SessionService);
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceMemberService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceInvitationService }),
    );
    expect(
      (AuthModule.forRoot({}).imports?.[0] as DynamicModule).exports,
    ).toContain(MODULE_OPTIONS_TOKEN);
    expect(exports).toContain(UserService);
    expect(exports).toContain(WorkspaceApiKeyService);
    expect(exports).toContain(AuthGuard);
    expect(exports).toContain(AuthService);
    expect(exports).not.toContainEqual(
      expect.objectContaining({ name: "AccessControlService" }),
    );
    expect(exports).toContain(SessionService);
    expect(exports).toContain(WorkspaceService);
    expect(exports).toContain(WorkspaceMemberService);
    expect(exports).toContain(WorkspaceInvitationService);
  });

  it.each([undefined, {}, { enabled: false }])(
    "uses only base adapter models when workspace is %j",
    (workspace) => {
      getAuthProvider().useFactory(
        { secret, workspace },
        { em: {} },
        undefined,
        undefined,
        undefined,
        createTestAuthContext({ em: {} }?.em, { secret, workspace }),
      );
      expect(mockMikroOrmAdapter).toHaveBeenCalledWith(
        expect.objectContaining({ entities: authEntityMap }),
      );
      expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("workspace");
    },
  );

  it("rejects the removed apiKey.member configuration with its replacement path", () => {
    expect(() =>
      getAuthProvider().useFactory(
        { secret, apiKey: { enabled: true, member: { enabled: true } } },
        { em: {} },
        undefined,
        undefined,
        undefined,
        createTestAuthContext({ em: {} }?.em, {
          secret,
          apiKey: { enabled: true, member: { enabled: true } },
        }),
      ),
    ).toThrow("apiKey.member has been removed; use apiKey.workspace");
  });
  it("rejects member API-key configuration without enabled workspace features", () => {
    expect(() =>
      getAuthProvider().useFactory(
        { secret, apiKey: { enabled: true, workspace: { enabled: true } } },
        { em: {} },
        undefined,
        undefined,
        undefined,
        createTestAuthContext({ em: {} }?.em, {
          secret,
          apiKey: { enabled: true, workspace: { enabled: true } },
        }),
      ),
    ).toThrow("apiKey.workspace requires workspace.enabled: true");
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });

  it("rejects the removed system-account key configuration with its replacement path", () => {
    expect(() =>
      getAuthProvider().useFactory(
        { secret, apiKey: { systemAccount: { enabled: true } } },
        { em: {} },
        undefined,
        undefined,
        undefined,
        createTestAuthContext({ em: {} }?.em, {
          secret,
          apiKey: { systemAccount: { enabled: true } },
        }),
      ),
    ).toThrow("apiKey.systemAccount has been removed; use apiKey.system");
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });

  it("accepts system authentication without enabling administrative APIs", () => {
    getAuthProvider().useFactory(
      { secret, apiKey: { enabled: true, system: { enabled: true } } },
      { em: {} },
      undefined,
      undefined,
      undefined,
      createTestAuthContext({ em: {} }?.em, {
        secret,
        apiKey: { enabled: true, system: { enabled: true } },
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledOnce();
  });

  it("should register synchronous options", () => {
    const options = { workspace: { enabled: true }, entities, secret };
    const dynamicModule = AuthModule.forRoot(options);
    const hostModule = dynamicModule.imports?.[0] as DynamicModule;
    expect(dynamicModule.module).toBe(AuthModule);
    expect(hostModule.providers).toEqual(
      expect.arrayContaining([
        {
          provide: MODULE_OPTIONS_TOKEN,
          useValue: options,
        },
      ]),
    );
  });
  it("should register asynchronous options without wrapping the factory", async () => {
    class AsyncUser extends BaseUser {}
    class AsyncWorkspace extends BaseWorkspace {}
    const asyncEntities = {
      ...entities,
      user: AsyncUser,
      workspace: AsyncWorkspace,
    };
    const useFactory = vi.fn(() =>
      Promise.resolve({
        entities: asyncEntities,
        secret,
      }),
    );
    const dynamicModule = AuthModule.forRootAsync({
      useFactory,
    });
    const hostModule = dynamicModule.imports?.[0] as DynamicModule;
    const optionsProvider = (hostModule.providers as any[])?.find(
      (provider) =>
        typeof provider === "object" &&
        provider !== null &&
        "provide" in provider &&
        provider.provide === MODULE_OPTIONS_TOKEN,
    );
    expect(dynamicModule.module).toBe(AuthModule);
    expect(optionsProvider).toEqual(
      expect.objectContaining({
        inject: [],
        provide: MODULE_OPTIONS_TOKEN,
        useFactory: expect.any(Function),
      }),
    );
    if (!optionsProvider || !("useFactory" in optionsProvider)) {
      throw new TypeError("Auth module options provider is unavailable");
    }
    await expect(optionsProvider.useFactory()).resolves.toEqual({
      entities: asyncEntities,
      secret,
    });
    expect(useFactory).toHaveBeenCalledTimes(1);
    expect(optionsProvider.useFactory).toBe(useFactory);
  });
  it("should create better-auth with validated options and MikroORM adapter", () => {
    process.env.AUTH_URL = "https://auth.example.com";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    const mailer = {
      sendMail: vi.fn(),
    } as unknown as Mailer;
    const auth = authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      mailer,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(auth).toEqual({
      api: {},
      options: expect.any(Object),
    });
    expect(mockMikroOrmAdapter).toHaveBeenCalledWith({
      defaultUserRole: "user",
      entities: { ...authEntityMap, ...workspaceEntityMap },
      orm,
    });
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: "https://auth.example.com",
        database: {
          options: {
            defaultUserRole: "user",
            entities: { ...authEntityMap, ...workspaceEntityMap },
            orm,
          },
          type: "mikro-orm-adapter",
        },
        secret,
      }),
    );
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("account");
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("entities");
    expect(authProvider.inject).toEqual([
      { token: MODULE_OPTIONS_TOKEN, optional: true },
      MikroORM,
      Mailer,
      HashService,
      UserDeletionService,
      AuthContext,
      ApplicationConfig,
      ConfigService,
    ]);
  });
  it("initializes one backend after the host configures its global prefix", async () => {
    const config = new ApplicationConfig();
    const options = { secret };
    const auth = getAuthProvider().useFactory(
      options,
      { em: {} },
      undefined,
      undefined,
      undefined,
      createTestAuthContext({}, options),
      config,
    );
    // Reading the handler during middleware construction must not freeze the path.
    expect(auth.handler).toEqual(expect.any(Function));
    expect(mockBetterAuth).not.toHaveBeenCalled();
    config.setGlobalPrefix("v2");
    await (auth as unknown as OnModuleInit).onModuleInit();
    await (auth as unknown as OnModuleInit).onModuleInit();
    expect(auth.options.basePath).toBe("/v2/auth");
    expect(auth.api).toEqual({});
    expect(mockBetterAuth).toHaveBeenCalledOnce();
  });
  it.each(["api", "options", "$context"])(
    "does not freeze the HTTP path after an early %s read",
    async (property) => {
      const config = new ApplicationConfig();
      const options = { secret };
      const auth = getAuthProvider().useFactory(
        options,
        { em: {} },
        undefined,
        undefined,
        undefined,
        createTestAuthContext({}, options),
        config,
      );
      Reflect.get(auth, property);
      config.setGlobalPrefix("api");
      await (auth as unknown as OnModuleInit).onModuleInit();
      expect(auth.options.basePath).toBe("/api/auth");
      expect(mockBetterAuth.mock.calls.at(-1)?.[0].basePath).toBe("/api/auth");
    },
  );
  it("preserves an empty public URL for standalone backend creation", () => {
    const options = { secret, baseURL: "" };
    const auth = getAuthProvider().useFactory(
      options,
      { em: {} },
      undefined,
      undefined,
      undefined,
      createTestAuthContext({}, options),
    );
    expect(auth.options.baseURL).toBe("");
    expect(mockBetterAuth).toHaveBeenCalledOnce();
  });
  it("preserves explicit upstream options ahead of environment defaults", () => {
    process.env.APP_NAME = "Environment app";
    process.env.AUTH_URL = "https://environment.example.com";
    const options = {
      workspace: { enabled: true },
      secret,
      appName: "Configured app",
      baseURL: "https://configured.example.com",
      basePath: "/custom-auth",
      session: { expiresIn: 3600, updateAge: 0 },
      trustedOrigins: ["https://client.example.com"],
    };
    getAuthProvider().useFactory(
      options,
      { em: {} },
      undefined,
      undefined,
      undefined,
      createTestAuthContext({ em: {} }?.em, options),
    );
    const upstreamOptions = { ...options };
    Reflect.deleteProperty(upstreamOptions, "workspace");
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining(upstreamOptions),
    );
    expect(mockBetterAuth.mock.calls[0]?.[0].session).toBe(options.session);
    expect(mockBetterAuth.mock.calls[0]?.[0].trustedOrigins).toBe(
      options.trustedOrigins,
    );
  });
  it("preserves hyphenated lifecycle roles in the auth adapter configuration", () => {
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        secret,
        user: {
          roles: { "super-admin": ["user:read"] },
          defaultRole: "super-admin",
          adminRoles: ["super-admin"],
        },
      },
      { em: {} },
      undefined,
      undefined,
      undefined,
      createTestAuthContext({ em: {} }?.em, {
        workspace: { enabled: true },
        secret,
        user: {
          roles: { "super-admin": ["user:read"] },
          defaultRole: "super-admin",
          adminRoles: ["super-admin"],
        },
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        database: expect.objectContaining({
          options: expect.objectContaining({ defaultUserRole: "super-admin" }),
        }),
      }),
    );
  });
  it.each([
    { apiKey: {} },
    {
      apiKey: {
        user: {
          allowedPermissions: ["user:read", "workspace:update"],
          defaultPermissions: ["workspace:update"],
        },
        workspace: {
          allowedPermissions: ["workspace:update"],
          defaultPermissions: ["workspace:update"],
        },
      },
    },
    {
      apiKey: {
        user: { allowedPermissions: ["user:read"] },
        workspace: { allowedPermissions: [] },
      },
    },
    {
      apiKey: {
        user: { defaultPermissions: ["user:read", "workspace-member:invite"] },
        workspace: { defaultPermissions: ["workspace:update"] },
      },
    },
  ])(
    "accepts lowercase permission catalogs with API-key options $apiKey",
    ({ apiKey }) => {
      const authProvider = getAuthProvider();
      expect(() =>
        authProvider.useFactory(
          {
            entities,
            secret,
            user: {
              permissions: ["user:read", "report:export"],
              roles: { user: [], admin: ["user:read"] },
            },
            workspace: {
              enabled: true,
              permissions: ["workspace:update"],
              roles: { owner: ["workspace:update"], member: [] },
            },
            apiKey,
          },
          { em: {} },
          undefined,
          undefined,
          undefined,
          createTestAuthContext({ em: {} }?.em, {
            entities,
            secret,
            user: {
              permissions: ["user:read", "report:export"],
              roles: { user: [], admin: ["user:read"] },
            },
            workspace: {
              enabled: true,
              permissions: ["workspace:update"],
              roles: { owner: ["workspace:update"], member: [] },
            },
            apiKey,
          }),
        ),
      ).not.toThrow();
      expect(mockBetterAuth).toHaveBeenCalledOnce();
    },
  );
  it.each([
    [
      "user",
      {
        user: {
          permissions: ["user:read"],
          roles: { admin: ["unknown:delete"] },
        },
      },
      'Role "admin" contains unknown user permissions: unknown:delete',
    ],
    [
      "workspace",
      {
        workspace: {
          enabled: true,
          permissions: ["workspace:update"],
          roles: { owner: ["unknown:delete"] },
        },
      },
      'Role "owner" contains unknown workspace permissions: unknown:delete',
    ],
  ])(
    "rejects %s roles outside their permission catalog",
    (_, config, error) => {
      const authProvider = getAuthProvider();
      expect(() =>
        authProvider.useFactory(
          withAuthTestFeatures({
            workspace: { enabled: true },
            entities,
            secret,
            ...config,
          }),
          {
            em: {},
          },
          undefined,
          undefined,
          undefined,
          createTestAuthContext(
            {
              em: {},
            }?.em,
            withAuthTestFeatures({
              workspace: { enabled: true },
              entities,
              secret,
              ...config,
            }),
          ),
        ),
      ).toThrow(error);
      expect(mockBetterAuth).not.toHaveBeenCalled();
    },
  );
  it.each([
    [
      "user defaultRole",
      {
        user: {
          defaultRole: "customer",
          permissions: [],
          roles: { user: [] },
        },
      },
      'user.defaultRole references unknown role "customer"',
    ],
    [
      "user adminRoles",
      {
        user: {
          adminRoles: ["administrator"],
          permissions: [],
          roles: { admin: [], user: [] },
        },
      },
      'user.adminRoles references unknown role "administrator"',
    ],
    [
      "workspace defaultRole",
      {
        workspace: {
          enabled: true,
          defaultRole: "viewer",
          permissions: [],
          roles: { member: [], owner: [] },
        },
      },
      'workspace.defaultRole references unknown role "viewer"',
    ],
    [
      "workspace creatorRole",
      {
        workspace: {
          enabled: true,
          creatorRole: "creator",
          permissions: [],
          roles: { member: [], owner: [] },
        },
      },
      'workspace.creatorRole references unknown role "creator"',
    ],
  ])("rejects an unknown %s", (_, config, error) => {
    const authProvider = getAuthProvider();
    expect(() =>
      authProvider.useFactory(
        withAuthTestFeatures({
          workspace: { enabled: true },
          entities,
          secret,
          ...config,
        }),
        {
          em: {},
        },
        undefined,
        undefined,
        undefined,
        createTestAuthContext(
          {
            em: {},
          }?.em,
          withAuthTestFeatures({
            workspace: { enabled: true },
            entities,
            secret,
            ...config,
          }),
        ),
      ),
    ).toThrow(error);
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
  it.each([
    [
      "user-only defaults that cannot be applied to member keys",
      {
        apiKey: {
          user: { defaultPermissions: ["user:read"] },
          workspace: { defaultPermissions: ["user:read"] },
        },
      },
      "apiKey.workspace.defaultPermissions contains unknown permissions: user:read",
    ],
    [
      "allowed permissions outside the configured catalogs",
      {
        apiKey: {
          user: { allowedPermissions: ["unknown:read"] },
          workspace: { allowedPermissions: ["unknown:read"] },
        },
      },
      "apiKey.user.allowedPermissions contains unknown permissions: unknown:read",
    ],
    [
      "default permissions outside the configured catalogs",
      {
        apiKey: {
          user: { defaultPermissions: ["unknown:read"] },
          workspace: { defaultPermissions: ["unknown:read"] },
        },
      },
      "apiKey.user.defaultPermissions contains unknown permissions: unknown:read",
    ],
    [
      "default permissions outside allowedPermissions",
      {
        apiKey: {
          user: {
            allowedPermissions: ["workspace:update"],
            defaultPermissions: ["workspace:delete"],
          },
          workspace: {
            allowedPermissions: ["workspace:update"],
            defaultPermissions: ["workspace:delete"],
          },
        },
      },
      "apiKey.user.defaultPermissions contains permissions outside apiKey.user.allowedPermissions: workspace:delete",
    ],
  ])("rejects API-key %s", (_, config, error) => {
    const authProvider = getAuthProvider();
    expect(() =>
      authProvider.useFactory(
        withAuthTestFeatures({
          workspace: { enabled: true },
          entities,
          secret,
          ...config,
        }),
        {
          em: {},
        },
        undefined,
        undefined,
        undefined,
        createTestAuthContext(
          {
            em: {},
          }?.em,
          withAuthTestFeatures({
            workspace: { enabled: true },
            entities,
            secret,
            ...config,
          }),
        ),
      ),
    ).toThrow(error);
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
  it("should forward account options without weakening OAuth state checks", () => {
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        account: {
          updateAccountOnSignIn: false,
        },
        entities,
        secret,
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
          workspace: { enabled: true },
          account: {
            updateAccountOnSignIn: false,
          },
          entities,
          secret,
        },
      ),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        account: {
          updateAccountOnSignIn: false,
        },
      }),
    );
  });
  it("should allow explicitly opting out of the OAuth state cookie check", () => {
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        account: {
          skipStateCookieCheck: true,
        },
        entities,
        secret,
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
          workspace: { enabled: true },
          account: {
            skipStateCookieCheck: true,
          },
          entities,
          secret,
        },
      ),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        account: {
          skipStateCookieCheck: true,
        },
      }),
    );
  });
  it("should coordinate Better Auth user deletion through one transaction", async () => {
    const beforeDelete = vi.fn();
    const deleteUser = vi.fn();
    const authProvider = getAuthProvider();
    const user = { id: "user-1" };
    const request = new Request("https://app.example.com/api/auth/delete-user");
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        entities,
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
          workspace: { enabled: true },
          entities,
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
      const actor = Object.assign(new BaseUser(), { id: "actor" });
      const deleteUser = vi.fn().mockResolvedValue(actor);
      if (state === "failure") {
        deleteUser.mockRejectedValue(new Error("Commit failed"));
      }
      getAuthProvider().useFactory(
        {
          workspace: { enabled: true },
          entities,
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
            workspace: { enabled: true },
            entities,
            secret,
            user: { deleteUser: { enabled: true } },
          },
        ),
      );
      const hook =
        mockBetterAuth.mock.calls[0]?.[0].user.deleteUser.beforeDelete;
      await RequestContext.run(
        async () => {
          RequestContext.set(BaseUser, actor);
          const operation = hook(
            { id: state === "other" ? "other" : actor.id },
            new Request("https://example.com/delete"),
          );
          if (state === "failure") {
            await expect(operation).rejects.toThrow("Commit failed");
          } else {
            await operation;
          }
          expect(RequestContext.get(BaseUser)).toBe(
            state === "current" ? undefined : actor,
          );
        },
        { type: "test" },
      );
    },
  );
  it("should propagate transactional user deletion failures to Better Auth", async () => {
    const authProvider = getAuthProvider();
    const error = new Error("database unavailable");
    const deleteUser = vi.fn().mockRejectedValue(error);
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        entities,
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
          workspace: { enabled: true },
          entities,
          secret,
          user: { deleteUser: { enabled: true } },
        },
      ),
    );
    await expect(
      mockBetterAuth.mock.calls[0]?.[0].user.deleteUser.beforeDelete(
        { id: "owner-1" },
        new Request("https://app.example.com/api/auth/delete-user"),
      ),
    ).rejects.toBe(error);
  });
  it("should send verification emails through the injected mailer", async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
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
        { workspace: { enabled: true }, entities, secret },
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
        entities,
        middleware: { register: false },
        secondaryStorage: { get: vi.fn() },
        secret,
        unexpectedOption: "must-not-pass-through",
        user: {},
        workspace: { enabled: true, sendWorkspaceInvitationEmail: vi.fn() },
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
          entities,
          middleware: { register: false },
          secondaryStorage: { get: vi.fn() },
          secret,
          unexpectedOption: "must-not-pass-through",
          user: {},
          workspace: { enabled: true, sendWorkspaceInvitationEmail: vi.fn() },
        },
      ),
    );
    expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("user");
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
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        emailAndPassword: {
          disableSignUp: false,
          enabled: true,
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
  it("should disable email, OIDC, and social signup when the global signup disable flag is enabled", () => {
    process.env.AUTH_DISABLE_SIGN_UP = "true";
    setGithubEnv();
    setGoogleEnv();
    setOidcEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        emailAndPassword: expect.objectContaining({
          disableSignUp: true,
        }),
        socialProviders: {
          github: expect.objectContaining({
            disableSignUp: true,
          }),
          google: expect.objectContaining({
            disableSignUp: true,
          }),
        },
      }),
    );
    expect(mockGenericOAuth).toHaveBeenCalledWith({
      config: [
        expect.objectContaining({
          disableSignUp: true,
          providerId: "oidc",
        }),
      ],
    });
  });
  it("should create dedicated Google and GitHub social providers from env", () => {
    setGithubEnv();
    setGoogleEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        socialProviders: {
          github: {
            clientId: "github-client-id",
            clientSecret: "github-client-secret",
            disableSignUp: false,
            enabled: true,
          },
          google: {
            clientId: "google-client-id",
            clientSecret: "google-client-secret",
            disableSignUp: false,
            enabled: true,
          },
        },
      }),
    );
    expect(mockGenericOAuth).not.toHaveBeenCalled();
  });
  it("should disable signup for provider-specific social provider flags", () => {
    process.env.AUTH_GITHUB_DISABLE_SIGN_UP = "true";
    process.env.AUTH_GOOGLE_DISABLE_SIGN_UP = "true";
    setGithubEnv();
    setGoogleEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        socialProviders: {
          github: expect.objectContaining({
            disableSignUp: true,
          }),
          google: expect.objectContaining({
            disableSignUp: true,
          }),
        },
      }),
    );
  });
  it("should apply provider-specific social provider enabled flags", () => {
    setGoogleEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        socialProviders: {
          google: expect.objectContaining({
            enabled: true,
          }),
        },
      }),
    );
  });
  it("should disable manually configured social providers when provider enabled env is false", () => {
    process.env.AUTH_GITHUB_ENABLED = "false";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        entities,
        secret,
        providers: [
          {
            id: "github",
            clientId: "github-client-id",
            clientSecret: "github-client-secret",
            enabled: true,
          },
        ],
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
        providers: [
          {
            id: "github",
            clientId: "github-client-id",
            clientSecret: "github-client-secret",
            enabled: true,
          },
        ],
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        socialProviders: {
          github: {
            clientId: "github-client-id",
            clientSecret: "github-client-secret",
            enabled: false,
          },
        },
      }),
    );
  });
  it.each([
    ["AUTH_GOOGLE_CLIENT_ID", setGoogleEnv],
    ["AUTH_GOOGLE_CLIENT_SECRET", setGoogleEnv],
    ["AUTH_GITHUB_CLIENT_ID", setGithubEnv],
    ["AUTH_GITHUB_CLIENT_SECRET", setGithubEnv],
  ])(
    "should reject missing %s when social provider env is configured",
    (envName, setEnv) => {
      setEnv();
      process.env[envName] = "";
      const orm = {
        em: {},
      } as unknown as MikroORM;
      const authProvider = getAuthProvider();
      expect(() =>
        authProvider.useFactory(
          { workspace: { enabled: true }, entities, secret },
          orm,
          undefined,
          undefined,
          undefined,
          createTestAuthContext(orm?.em, {
            workspace: { enabled: true },
            entities,
            secret,
          }),
        ),
      ).toThrow(envName);
    },
  );
  it("should keep signup enabled when the global signup disable flag is not true", () => {
    process.env.AUTH_DISABLE_SIGN_UP = "false";
    setOidcEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockGenericOAuth).toHaveBeenCalledWith({
      config: [
        expect.objectContaining({
          disableSignUp: false,
          providerId: "oidc",
        }),
      ],
    });
  });
  it("should register custom Generic OAuth providers alongside environment OIDC", () => {
    setOidcEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    const companyProvider = {
      id: "company",
      name: "Company SSO",
      clientId: "company-client-id",
      clientSecret: "company-client-secret",
      discoveryUrl:
        "https://accounts.example.com/.well-known/openid-configuration",
    };
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        entities,
        providers: [companyProvider],
        secret,
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        providers: [companyProvider],
        secret,
      }),
    );
    expect(mockGenericOAuth).toHaveBeenCalledWith({
      config: [
        {
          clientId: companyProvider.clientId,
          clientSecret: companyProvider.clientSecret,
          discoveryUrl: companyProvider.discoveryUrl,
          name: companyProvider.name,
          providerId: companyProvider.id,
        },
        expect.objectContaining({ providerId: "oidc" }),
      ],
    });
  });
  it("should apply the global signup restriction to custom Generic OAuth providers", () => {
    process.env.AUTH_DISABLE_SIGN_UP = "true";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        entities,
        providers: [
          {
            id: "company",
            clientId: "company-client-id",
            clientSecret: "company-client-secret",
            authorizationUrl: "https://accounts.example.com/authorize",
            tokenUrl: "https://accounts.example.com/token",
            userInfoUrl: "https://accounts.example.com/userinfo",
          },
        ],
        secret,
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        providers: [
          {
            id: "company",
            clientId: "company-client-id",
            clientSecret: "company-client-secret",
            authorizationUrl: "https://accounts.example.com/authorize",
            tokenUrl: "https://accounts.example.com/token",
            userInfoUrl: "https://accounts.example.com/userinfo",
          },
        ],
        secret,
      }),
    );
    expect(mockGenericOAuth).toHaveBeenCalledWith({
      config: [
        expect.objectContaining({
          disableSignUp: true,
          providerId: "company",
        }),
      ],
    });
  });
  it("should reject duplicate Generic OAuth provider identifiers", () => {
    setOidcEnv();
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    expect(() =>
      authProvider.useFactory(
        {
          workspace: { enabled: true },
          entities,
          providers: [
            {
              id: "oidc",
              clientId: "duplicate-client-id",
              clientSecret: "duplicate-client-secret",
              discoveryUrl:
                "https://duplicate.example.com/.well-known/openid-configuration",
            },
          ],
          secret,
        },
        orm,
        undefined,
        undefined,
        undefined,
        createTestAuthContext(orm?.em, {
          workspace: { enabled: true },
          entities,
          providers: [
            {
              id: "oidc",
              clientId: "duplicate-client-id",
              clientSecret: "duplicate-client-secret",
              discoveryUrl:
                "https://duplicate.example.com/.well-known/openid-configuration",
            },
          ],
          secret,
        }),
      ),
    ).toThrow('Generic OAuth provider ID "oidc" is configured more than once.');
  });
  it("should skip OIDC plugin registration when OIDC env is not configured", () => {
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockGenericOAuth).not.toHaveBeenCalled();
  });
  it("should skip OIDC plugin registration when OIDC credentials are configured but AUTH_OIDC_ENABLED is unset", () => {
    process.env.AUTH_OIDC_CLIENT_ID = "oidc-client-id";
    process.env.AUTH_OIDC_CLIENT_SECRET = "oidc-client-secret";
    process.env.AUTH_OIDC_DISCOVERY_URL =
      "https://oidc.example.com/.well-known/openid-configuration";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      { workspace: { enabled: true }, entities, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
      }),
    );
    expect(mockGenericOAuth).not.toHaveBeenCalled();
  });
  it("propagates OIDC configuration errors before initializing Better Auth", () => {
    setOidcEnv();
    process.env.AUTH_OIDC_CLIENT_ID = "";
    const authProvider = getAuthProvider();
    const orm = { em: {} } as unknown as MikroORM;

    expect(() =>
      authProvider.useFactory(
        { workspace: { enabled: true }, secret },
        orm,
        undefined,
        undefined,
        undefined,
        createTestAuthContext(orm?.em, {
          workspace: { enabled: true },
          secret,
        }),
      ),
    ).toThrow("AUTH_OIDC_CLIENT_ID");
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
  it("should merge email auth options without dropping email signup disable env flags", () => {
    process.env.AUTH_EMAIL_DISABLE_SIGN_UP = "true";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        emailAndPassword: {
          enabled: true,
          maxPasswordLength: 128,
        },
        entities,
        secret,
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        emailAndPassword: {
          enabled: true,
          maxPasswordLength: 128,
        },
        entities,
        secret,
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        emailAndPassword: {
          disableSignUp: true,
          enabled: true,
          maxPasswordLength: 128,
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
  it("should merge social provider options without dropping env signup disable flags", () => {
    process.env.AUTH_DISABLE_SIGN_UP = "true";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        workspace: { enabled: true },
        entities,
        secret,
        providers: [
          {
            id: "apple",
            clientId: "apple-client-id",
            clientSecret: "apple-client-secret",
          },
          {
            id: "google",
            clientId: "google-client-id",
            clientSecret: "google-client-secret",
            scope: ["email"],
          },
        ],
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
        entities,
        secret,
        providers: [
          {
            id: "apple",
            clientId: "apple-client-id",
            clientSecret: "apple-client-secret",
          },
          {
            id: "google",
            clientId: "google-client-id",
            clientSecret: "google-client-secret",
            scope: ["email"],
          },
        ],
      }),
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        socialProviders: {
          apple: {
            clientId: "apple-client-id",
            clientSecret: "apple-client-secret",
          },
          google: {
            clientId: "google-client-id",
            clientSecret: "google-client-secret",
            disableSignUp: true,
            scope: ["email"],
          },
        },
      }),
    );
  });
  it("validates the secret before initializing Better Auth", () => {
    const authProvider = getAuthProvider();
    const orm = { em: {} } as unknown as MikroORM;

    expect(() =>
      authProvider.useFactory(
        { workspace: { enabled: true }, secret: "short" },
        orm,
        undefined,
        undefined,
        undefined,
        createTestAuthContext(orm?.em, {
          workspace: { enabled: true },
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
        entities,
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
  it("should use defaults and skip auth middleware registration when disabled", async () => {
    const auth = {
      api: {},
    };
    const authMiddleware = {} as AuthMiddleware;
    Object.setPrototypeOf(authMiddleware, AuthMiddleware.prototype);
    const { authProxy, middlewareManager, middlewareProxy } =
      createMiddlewareManager();
    await createAuthModule(
      auth,
      {
        entities,
        middleware: {
          register: false,
        },
      },
      middlewareManager,
      authMiddleware,
    );
    expect(middlewareManager.globalExclude).toHaveBeenCalledWith("/auth");
    expect(authProxy.forRoutes).toHaveBeenCalledWith("/auth");
    expect(middlewareProxy.dependencies).not.toHaveBeenCalled();
  });
});

describe("GraphQL registration metadata", () => {
  // Filter-scalar execution is covered by the example's real-server e2e tests.
  describe("auth GraphQL schema", () => {
    it("uses native Nest Resolver and Args decorators", () => {
      expect(Resolver).toBe(NestResolver);
      expect(Args).toBe(NestArgs);
    });
    it("binds every resolver to its GraphQL object name", () => {
      for (const [resolver, name] of [
        [AuthResolver, "User"],
        [UserResolver, "User"],
        [SessionResolver, "Session"],
        [UserApiKeyResolver, "User"],
        [WorkspaceApiKeyResolver, "WorkspaceMember"],
        [WorkspaceResolver, "Workspace"],
        [WorkspaceMemberResolver, "WorkspaceMember"],
        [WorkspaceInvitationResolver, "WorkspaceInvitation"],
      ] as const) {
        expect(Reflect.getMetadata("graphql:resolver_type", resolver)).toBe(
          name,
        );
      }
    });
    it("registers all root APIs in AuthModule", () => {
      expect(AuthModule).toHaveProperty("forRoot");
      expect(
        Reflect.getMetadata("providers", AuthCoreModule).map(
          (provider: any) => provider.provide ?? provider,
        ),
      ).toEqual(
        expect.arrayContaining([
          AuthResolver,
          UserResolver,
          SessionResolver,
          UserApiKeyResolver,
          WorkspaceApiKeyResolver,
          WorkspaceResolver,
          WorkspaceMemberResolver,
          WorkspaceInvitationResolver,
        ]),
      );
    });
    it("leaves authorization to services without resolver permission metadata", () => {
      for (const resolver of [
        AuthResolver,
        UserResolver,
        SessionResolver,
        UserApiKeyResolver,
        WorkspaceApiKeyResolver,
        WorkspaceResolver,
        WorkspaceMemberResolver,
        WorkspaceInvitationResolver,
      ]) {
        for (const name of Object.getOwnPropertyNames(resolver.prototype)) {
          const method = Object.getOwnPropertyDescriptor(
            resolver.prototype,
            name,
          )?.value;
          if (typeof method !== "function") {
            continue;
          }
          expect(
            Reflect.getMetadata(PRE_AUTHORIZE_METADATA, method),
          ).toBeUndefined();
        }
      }
    });
  });
});
