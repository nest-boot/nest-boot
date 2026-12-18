import { MikroORM } from "@mikro-orm/core";
import { ConfigService } from "@nest-boot/config";

import { createTestAuthContext } from "../test/fixtures/auth-context.fixture.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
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
 * Sets the environment required to enable the OIDC test provider.
 */
function setOidcEnv(): void {
  process.env.AUTH_OIDC_ENABLED = "true";
  process.env.AUTH_OIDC_CLIENT_ID = "oidc-client-id";
  process.env.AUTH_OIDC_CLIENT_SECRET = "oidc-client-secret";
  process.env.AUTH_OIDC_DISCOVERY_URL =
    "https://oidc.example.com/.well-known/openid-configuration";
}

/**
 * Sets the environment required to enable the Google test provider.
 */
function setGoogleEnv(): void {
  process.env.AUTH_GOOGLE_ENABLED = "true";
  process.env.AUTH_GOOGLE_CLIENT_ID = "google-client-id";
  process.env.AUTH_GOOGLE_CLIENT_SECRET = "google-client-secret";
}

/**
 * Sets the environment required to enable the GitHub test provider.
 */
function setGithubEnv(): void {
  process.env.AUTH_GITHUB_ENABLED = "true";
  process.env.AUTH_GITHUB_CLIENT_ID = "github-client-id";
  process.env.AUTH_GITHUB_CLIENT_SECRET = "github-client-secret";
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

describe("AuthModule OAuth", () => {
  beforeEach(() => {
    mockBetterAuth.mockClear();
    mockGenericOAuth.mockClear();
    mockMikroOrmAdapter.mockClear();
    clearAuthTestEnv();
  });

  it("should forward account options without weakening OAuth state checks", () => {
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        features: { workspace: { enabled: true } },
        account: {
          updateAccountOnSignIn: false,
        },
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
          features: { workspace: { enabled: true } },
          account: {
            updateAccountOnSignIn: false,
          },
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
        features: { workspace: { enabled: true } },
        account: {
          skipStateCookieCheck: true,
        },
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
          features: { workspace: { enabled: true } },
          account: {
            skipStateCookieCheck: true,
          },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
        features: { workspace: { enabled: true } },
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
        features: { workspace: { enabled: true } },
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
          { features: { workspace: { enabled: true } }, secret },
          orm,
          undefined,
          undefined,
          undefined,
          createTestAuthContext(orm?.em, {
            features: { workspace: { enabled: true } },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
        features: { workspace: { enabled: true } },
        providers: [companyProvider],
        secret,
      },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
        features: { workspace: { enabled: true } },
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
        features: { workspace: { enabled: true } },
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
          features: { workspace: { enabled: true } },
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
          features: { workspace: { enabled: true } },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
      { features: { workspace: { enabled: true } }, secret },
      orm,
      undefined,
      undefined,
      undefined,
      createTestAuthContext(orm?.em, {
        features: { workspace: { enabled: true } },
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
        { features: { workspace: { enabled: true } }, secret },
        orm,
        undefined,
        undefined,
        undefined,
        createTestAuthContext(orm?.em, {
          features: { workspace: { enabled: true } },
          secret,
        }),
      ),
    ).toThrow("AUTH_OIDC_CLIENT_ID");
    expect(mockBetterAuth).not.toHaveBeenCalled();
  });
  it("should merge social provider options without dropping env signup disable flags", () => {
    process.env.AUTH_DISABLE_SIGN_UP = "true";
    const orm = {
      em: {},
    } as unknown as MikroORM;
    const authProvider = getAuthProvider();
    authProvider.useFactory(
      {
        features: { workspace: { enabled: true } },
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
        features: { workspace: { enabled: true } },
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
});
