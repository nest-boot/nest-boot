import assert from "node:assert/strict";

import { MikroORM } from "@mikro-orm/core";
import { ConfigService } from "@nest-boot/config";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { type FactoryProvider, type OnModuleInit } from "@nestjs/common";
import { MODULE_METADATA } from "@nestjs/common/constants";
import { ApplicationConfig } from "@nestjs/core";

import { createConfigStub } from "../../config/test/fixtures/create-config-stub.mjs";
import { createTestAuthContext } from "../test/fixtures/auth-context.fixture.js";
import { AdminUserService } from "./admin/services/admin-user.service.js";
import { ApiKeyRepository } from "./api-key/repositories/api-key.repository.js";
import { SystemApiKeyRepository } from "./api-key/repositories/system-api-key.repository.js";
import { UserApiKeyRepository } from "./api-key/repositories/user-api-key.repository.js";
import { WorkspaceApiKeyRepository } from "./api-key/repositories/workspace-api-key.repository.js";
import { ApiKeyService } from "./api-key/services/api-key.service.js";
import { MODULE_OPTIONS_TOKEN } from "./auth.constants.js";
import { AuthCoreModule } from "./auth-core.module.js";
import { AUTH_TOKEN } from "./core/constants/auth.constants.js";
import {
  authEntityMap,
  workspaceEntityMap,
} from "./core/constants/auth-entity-map.constants.js";
import type { AuthFeatureOptions } from "./core/interfaces/auth-feature-options.interface.js";
import { AuthContextService } from "./core/services/auth-context.service.js";
import { UserDeletionService } from "./core/services/user-deletion.service.js";
import * as authExports from "./index.js";
import { OAUTH_JWT } from "./oauth-provider/constants/oauth-provider.constants.js";
import { OAuthGrantService } from "./oauth-provider/services/oauth-grant.service.js";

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
        ConfigService.instance,
      );
      return provider.useFactory(resolvedOptions, ...args.slice(1));
    },
  };
}

/**
 * Boots the adapter and request context with the same feature catalog.
 * @param features - Application declarations under test.
 */
function createAuthWithFeatures(features: AuthFeatureOptions) {
  const options = { secret, features };
  const orm = { em: {} };
  getAuthProvider().useFactory(
    options,
    orm,
    undefined,
    undefined,
    undefined,
    createTestAuthContext(orm.em, options),
  );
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
  it("exposes public services and keeps internal collaborators private", () => {
    const exported = Reflect.getMetadata(
      MODULE_METADATA.EXPORTS,
      AuthCoreModule,
    ) as unknown[];
    expect(exported).not.toContain(ApiKeyService);
    for (const repository of [
      ApiKeyRepository,
      UserApiKeyRepository,
      WorkspaceApiKeyRepository,
      SystemApiKeyRepository,
    ]) {
      expect(authExports).not.toHaveProperty(repository.name);
      expect(exported).not.toContain(repository);
    }
    expect(authExports).toHaveProperty("AdminUserService", AdminUserService);
    expect(authExports).not.toHaveProperty("AdminUserCredentialService");
    expect(authExports).not.toHaveProperty("AdminUserModerationService");
    expect(authExports).not.toHaveProperty("WorkspaceMemberMutationService");
    expect(authExports).not.toHaveProperty(
      "WorkspaceInvitationLifecycleService",
    );
  });

  it.each([undefined, { enabled: false }])(
    "uses only base adapter models when workspace is %j",
    (workspace) => {
      createAuthWithFeatures({ workspace });
      expect(mockMikroOrmAdapter).toHaveBeenCalledWith(
        expect.objectContaining({ entities: authEntityMap }),
      );
      expect(mockBetterAuth.mock.calls[0]?.[0]).not.toHaveProperty("workspace");
    },
  );

  it("rejects member API-key configuration without enabled workspace features", () => {
    expect(() => {
      createAuthWithFeatures({ apiKey: { workspace: { enabled: true } } });
    }).toThrow("features.apiKey.workspace requires features.workspace.enabled");
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });

  it("accepts system authentication without enabling administrative APIs", () => {
    createAuthWithFeatures({ apiKey: { system: { enabled: true } } });
    expect(mockBetterAuth).toHaveBeenCalledOnce();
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      mailer,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
      OAuthGrantService,
      { token: OAUTH_JWT, optional: true },
    ]);
  });
  it("initializes one backend independently of the global prefix", async () => {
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
    // Reading the handler during registration must preserve lazy initialization.
    expect(auth.handler).toEqual(expect.any(Function));
    expect(mockBetterAuth).not.toHaveBeenCalled();
    config.setGlobalPrefix("v2");
    await (auth as unknown as OnModuleInit).onModuleInit();
    await (auth as unknown as OnModuleInit).onModuleInit();
    expect(auth.options.basePath).toBe("/api/auth");
    expect(auth.api).toEqual({});
    expect(mockBetterAuth).toHaveBeenCalledOnce();
  });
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
      features: { workspace: { enabled: true } },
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
    Reflect.deleteProperty(upstreamOptions, "features");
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
    const configService = createConfigStub({
      APP_NAME: "ConfigService app",
      AUTH_SECRET: secret,
      AUTH_URL: "https://config-service.example.com",
    });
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
    createAuthWithFeatures({
      user: {
        roles: { "super-admin": ["admin.user:read"] },
        defaultRole: "super-admin",
        adminRoles: ["super-admin"],
      },
    });
    expect(mockBetterAuth).toHaveBeenCalledWith(
      expect.objectContaining({
        database: expect.objectContaining({
          options: expect.objectContaining({ defaultUserRole: "super-admin" }),
        }),
      }),
    );
  });
  it.each([
    { features: { apiKey: {} } },
    {
      features: {
        apiKey: {
          user: {
            enabled: true,
            allowedPermissions: ["admin.user:read", "workspace:update"],
            defaultPermissions: ["workspace:update"],
          },
          workspace: {
            enabled: true,
            allowedPermissions: ["workspace:update"],
            defaultPermissions: ["workspace:update"],
          },
        },
      },
    },
    {
      features: {
        apiKey: {
          user: { enabled: true, allowedPermissions: ["admin.user:read"] },
          workspace: { enabled: true, allowedPermissions: [] },
        },
      },
    },
    {
      features: {
        apiKey: {
          user: {
            enabled: true,
            defaultPermissions: ["admin.user:read", "workspace-member:invite"],
          },
          workspace: {
            enabled: true,
            defaultPermissions: ["workspace:update"],
          },
        },
      },
    },
  ])(
    "accepts lowercase permission catalogs with API-key options $features.apiKey",
    ({ features: { apiKey } }) => {
      createAuthWithFeatures({
        user: {
          permissions: ["admin.user:read", "report:export"],
          roles: { user: [], admin: ["admin.user:read"] },
        },
        workspace: {
          enabled: true,
          permissions: ["workspace:update"],
          roles: { owner: ["workspace:update"], member: [] },
        },
        apiKey,
      });
      expect(mockBetterAuth).toHaveBeenCalledOnce();
    },
  );
  it.each([
    [
      "user",
      {
        features: {
          user: {
            permissions: ["admin.user:read"],
            roles: { admin: ["unknown:delete"] },
          },
        },
      },
      'Role "admin" contains unknown user permissions: unknown:delete',
    ],
    [
      "workspace",
      {
        features: {
          workspace: {
            enabled: true,
            permissions: ["workspace:update"],
            roles: { owner: ["unknown:delete"] },
          },
        },
      },
      'Role "owner" contains unknown workspace permissions: unknown:delete',
    ],
  ])(
    "rejects %s roles outside their permission catalog",
    (_, config, error) => {
      expect(() => {
        createAuthWithFeatures({
          workspace: { enabled: true },
          ...config.features,
        });
      }).toThrow(error);
      expect(mockBetterAuth).not.toHaveBeenCalled();
    },
  );
  it.each([
    [
      "user defaultRole",
      {
        features: {
          user: {
            defaultRole: "customer",
            permissions: [],
            roles: { user: [] },
          },
        },
      },
      'features.user.defaultRole references unknown role "customer"',
    ],
    [
      "user adminRoles",
      {
        features: {
          user: {
            adminRoles: ["administrator"],
            permissions: [],
            roles: { admin: [], user: [] },
          },
        },
      },
      'features.user.adminRoles references unknown role "administrator"',
    ],
    [
      "workspace defaultRole",
      {
        features: {
          workspace: {
            enabled: true,
            defaultRole: "viewer",
            permissions: [],
            roles: { member: [], owner: [] },
          },
        },
      },
      'features.workspace.defaultRole references unknown role "viewer"',
    ],
    [
      "workspace creatorRole",
      {
        features: {
          workspace: {
            enabled: true,
            creatorRole: "creator",
            permissions: [],
            roles: { member: [], owner: [] },
          },
        },
      },
      'features.workspace.creatorRole references unknown role "creator"',
    ],
  ])("rejects an unknown %s", (_, config, error) => {
    expect(() => {
      createAuthWithFeatures({
        workspace: { enabled: true },
        ...config.features,
      });
    }).toThrow(error);
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
  it.each([
    [
      "user-only defaults that cannot be applied to member keys",
      {
        features: {
          apiKey: {
            user: { enabled: true, defaultPermissions: ["admin.user:read"] },
            workspace: {
              enabled: true,
              defaultPermissions: ["admin.user:read"],
            },
          },
        },
      },
      "features.apiKey.workspace.defaultPermissions contains unknown permissions: admin.user:read",
    ],
    [
      "allowed permissions outside the configured catalogs",
      {
        features: {
          apiKey: {
            user: { enabled: true, allowedPermissions: ["unknown:read"] },
            workspace: { enabled: true, allowedPermissions: ["unknown:read"] },
          },
        },
      },
      "features.apiKey.user.allowedPermissions contains unknown permissions: unknown:read",
    ],
    [
      "default permissions outside the configured catalogs",
      {
        features: {
          apiKey: {
            user: { enabled: true, defaultPermissions: ["unknown:read"] },
            workspace: { enabled: true, defaultPermissions: ["unknown:read"] },
          },
        },
      },
      "features.apiKey.user.defaultPermissions contains unknown permissions: unknown:read",
    ],
    [
      "default permissions outside allowedPermissions",
      {
        features: {
          apiKey: {
            user: {
              enabled: true,
              allowedPermissions: ["workspace:update"],
              defaultPermissions: ["workspace:delete"],
            },
            workspace: {
              enabled: true,
              allowedPermissions: ["workspace:update"],
              defaultPermissions: ["workspace:delete"],
            },
          },
        },
      },
      "features.apiKey.user.defaultPermissions contains permissions outside features.apiKey.user.allowedPermissions: workspace:delete",
    ],
  ])("rejects API-key %s", (_, config, error) => {
    expect(() => {
      createAuthWithFeatures({
        workspace: { enabled: true },
        ...config.features,
      });
    }).toThrow(error);
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
});
