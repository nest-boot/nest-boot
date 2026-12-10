import assert from "node:assert/strict";

import { MikroORM } from "@mikro-orm/core";
import { ConfigService } from "@nest-boot/config";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import {
  type DynamicModule,
  type FactoryProvider,
  type OnModuleInit,
} from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants";
import { APP_GUARD, ApplicationConfig } from "@nestjs/core";

import { createTestAuthContext } from "../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../test/fixtures/enabled-auth-features.fixture.js";
import { AdminUserService } from "./admin/services/admin-user.service.js";
import { AdminUserCredentialService } from "./admin/services/admin-user-credential.service.js";
import { AdminUserModerationService } from "./admin/services/admin-user-moderation.service.js";
import { WorkspaceApiKeyService } from "./api-key/services/workspace-api-key.service.js";
import { MODULE_OPTIONS_TOKEN } from "./auth.constants.js";
import { AuthModule } from "./auth.module.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./auth.module-definition.js";
import { AuthCoreModule } from "./auth-core.module.js";
import { AUTH_TOKEN } from "./core/constants/auth.constants.js";
import {
  authEntityMap,
  workspaceEntityMap,
} from "./core/constants/auth-entity-map.constants.js";
import { AuthGuard } from "./core/guards/auth.guard.js";
import { AuthHandlerMiddleware } from "./core/middlewares/auth-handler.middleware.js";
import { AuthService } from "./core/services/auth.service.js";
import { AuthContextService } from "./core/services/auth-context.service.js";
import { SessionService } from "./core/services/session.service.js";
import { UserService } from "./core/services/user.service.js";
import { UserDeletionService } from "./core/services/user-deletion.service.js";
import * as authExports from "./index.js";
import { WorkspaceService } from "./workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "./workspace/services/workspace-invitation.service.js";
import { WorkspaceInvitationLifecycleService } from "./workspace/services/workspace-invitation-lifecycle.service.js";
import { WorkspaceMemberService } from "./workspace/services/workspace-member.service.js";
import { WorkspaceMemberMutationService } from "./workspace/services/workspace-member-mutation.service.js";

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
 * Returns provider from AuthCoreModule metadata that constructs Better Auth.
 * @returns Provider wrapping AuthCoreModule's option and instance factories.
 */
function getAuthProvider(): FactoryProvider {
  const providers = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    AuthCoreModule,
  ) as FactoryProvider[];
  const optionsProvider = providers.find(
    (item) => item?.provide === MODULE_OPTIONS_TOKEN,
  );
  const provider = providers.find((item) => item?.provide === AUTH_TOKEN);
  assert(optionsProvider);
  assert(provider);
  return {
    ...provider,
    useFactory: (...args: unknown[]) => {
      const resolvedOptions = optionsProvider.useFactory(
        args[0],
        new ConfigService(),
      );
      return provider.useFactory(resolvedOptions, ...args.slice(1));
    },
  };
}

const { mockBetterAuth, mockGenericOAuth, mockMikroOrmAdapter } = vi.hoisted(
  () => ({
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
  }),
);

vi.mock("better-auth", async (importOriginal) => ({
  betterAuth: mockBetterAuth,
  getBaseURL: (await importOriginal<typeof import("better-auth")>()).getBaseURL,
}));

vi.mock("better-auth/plugins", () => ({
  genericOAuth: mockGenericOAuth,
}));

vi.mock("./core/adapters/utils/mikro-orm-adapter.util.js", () => ({
  mikroOrmAdapter: mockMikroOrmAdapter,
}));

describe("AuthModule", () => {
  beforeEach(() => {
    mockBetterAuth.mockClear();
    mockGenericOAuth.mockClear();
    mockMikroOrmAdapter.mockClear();
    clearAuthTestEnv();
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
    expect(providers).toContainEqual({
      provide: APP_GUARD,
      useExisting: AuthGuard,
    });
    expect(providers).toContain(AuthHandlerMiddleware);
    expect(providers).toContainEqual(UserService);
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: AdminUserService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: AdminUserCredentialService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: AdminUserModerationService }),
    );
    expect(providers).toContain(UserDeletionService);
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceApiKeyService }),
    );
    expect(providers).toContain(AuthService);
    expect(providers).toContainEqual(SessionService);
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceMemberMutationService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceMemberService }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({
        provide: WorkspaceInvitationLifecycleService,
      }),
    );
    expect(providers).toContainEqual(
      expect.objectContaining({ provide: WorkspaceInvitationService }),
    );
    expect(
      (AuthModule.forRoot({}).imports?.[0] as DynamicModule).exports,
    ).toContain(BASE_MODULE_OPTIONS_TOKEN);
    expect(exports).toContain(MODULE_OPTIONS_TOKEN);
    expect(exports).toContain(AdminUserService);
    expect(exports).toContain(UserService);
    expect(exports).not.toContain(AdminUserCredentialService);
    expect(exports).not.toContain(AdminUserModerationService);
    expect(exports).toContain(WorkspaceApiKeyService);
    expect(exports).toContain(AuthGuard);
    expect(exports).toContain(AuthService);
    expect(exports).toContain(SessionService);
    expect(exports).toContain(WorkspaceService);
    expect(exports).toContain(WorkspaceMemberService);
    expect(exports).not.toContain(WorkspaceMemberMutationService);
    expect(exports).toContain(WorkspaceInvitationService);
    expect(exports).not.toContain(WorkspaceInvitationLifecycleService);
    expect(authExports).toHaveProperty("AdminUserService", AdminUserService);
    expect(authExports).not.toHaveProperty("AdminUserCredentialService");
    expect(authExports).not.toHaveProperty("AdminUserModerationService");
    expect(authExports).not.toHaveProperty("WorkspaceMemberMutationService");
    expect(authExports).not.toHaveProperty(
      "WorkspaceInvitationLifecycleService",
    );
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
    const options = { workspace: { enabled: true }, secret };
    const dynamicModule = AuthModule.forRoot(options);
    const hostModule = dynamicModule.imports?.[0] as DynamicModule;
    expect(dynamicModule.module).toBe(AuthModule);
    expect(hostModule.providers).toEqual(
      expect.arrayContaining([
        {
          provide: BASE_MODULE_OPTIONS_TOKEN,
          useValue: options,
        },
      ]),
    );
  });
  it("should register asynchronous options without wrapping the factory", async () => {
    const useFactory = vi.fn(() =>
      Promise.resolve({
        workspace: { enabled: true },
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
        provider.provide === BASE_MODULE_OPTIONS_TOKEN,
    );
    expect(dynamicModule.module).toBe(AuthModule);
    expect(optionsProvider).toEqual(
      expect.objectContaining({
        inject: [],
        provide: BASE_MODULE_OPTIONS_TOKEN,
        useFactory: expect.any(Function),
      }),
    );
    if (!optionsProvider || !("useFactory" in optionsProvider)) {
      throw new TypeError("Auth module options provider is unavailable");
    }
    await expect(optionsProvider.useFactory()).resolves.toEqual({
      workspace: { enabled: true },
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
      { workspace: { enabled: true }, secret },
      orm,
      mailer,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        workspace: { enabled: true },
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
    expect(authProvider.inject).toEqual([
      MODULE_OPTIONS_TOKEN,
      MikroORM,
      Mailer,
      HashService,
      UserDeletionService,
      AuthContextService,
      ApplicationConfig,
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
  it("resolves auth configuration through injected ConfigService instead of process.env directly", () => {
    process.env.APP_NAME = "Ambient app";
    process.env.AUTH_URL = "https://ambient.example.com";
    const configService = new ConfigService({
      APP_NAME: "ConfigService app",
      AUTH_SECRET: secret,
      AUTH_URL: "https://config-service.example.com",
    });
    Reflect.set(configService, "skipProcessEnv", true);
    const providers = Reflect.getMetadata(
      MODULE_METADATA.PROVIDERS,
      AuthCoreModule,
    ) as any[];
    const rawOptionsProvider = providers.find(
      (provider) => provider.provide === MODULE_OPTIONS_TOKEN,
    );
    const rawAuthProvider = providers.find(
      (provider) => provider.provide === AUTH_TOKEN,
    );
    expect(rawOptionsProvider.inject).toContain(ConfigService);
    expect(rawAuthProvider.inject).not.toContain(ConfigService);
    const resolvedOptions = rawOptionsProvider.useFactory({}, configService);
    rawAuthProvider.useFactory(
      resolvedOptions,
      { em: {} },
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    );
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        appName: "ConfigService app",
        baseURL: "https://config-service.example.com",
        secret,
      }),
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
            secret,
            ...config,
          }),
        ),
      ),
    ).toThrow(error);
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
});
