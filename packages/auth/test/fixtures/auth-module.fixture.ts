import { ConfigService } from "@nest-boot/config";
import { MiddlewareManager } from "@nest-boot/middleware";
import { MODULE_METADATA } from "@nestjs/common/constants";
import { Test } from "@nestjs/testing";
import { type Mock, vi } from "vitest";

import { MODULE_OPTIONS_TOKEN } from "../../src/auth.constants.js";
import { AuthCoreModule } from "../../src/auth-core.module.js";
import { AUTH_TOKEN } from "../../src/core/constants/auth.constants.js";
import { AuthMiddleware } from "../../src/core/middlewares/auth.middleware.js";
import { AuthHandlerMiddleware } from "../../src/core/middlewares/auth-handler.middleware.js";

/** Valid deterministic secret for AuthModule unit tests. */
export const AUTH_TEST_SECRET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_abcdefghijklmnopqrstuvwxyz";

/**
 * Clears environment variables read by AuthModule option resolution.
 */
export function clearAuthTestEnv(): void {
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
}

/**
 * Sets the environment required to enable the OIDC test provider.
 */
export function setOidcEnv(): void {
  process.env.AUTH_OIDC_ENABLED = "true";
  process.env.AUTH_OIDC_CLIENT_ID = "oidc-client-id";
  process.env.AUTH_OIDC_CLIENT_SECRET = "oidc-client-secret";
  process.env.AUTH_OIDC_DISCOVERY_URL =
    "https://oidc.example.com/.well-known/openid-configuration";
}

/**
 * Sets the environment required to enable the Google test provider.
 */
export function setGoogleEnv(): void {
  process.env.AUTH_GOOGLE_ENABLED = "true";
  process.env.AUTH_GOOGLE_CLIENT_ID = "google-client-id";
  process.env.AUTH_GOOGLE_CLIENT_SECRET = "google-client-secret";
}

/**
 * Sets the environment required to enable the GitHub test provider.
 */
export function setGithubEnv(): void {
  process.env.AUTH_GITHUB_ENABLED = "true";
  process.env.AUTH_GITHUB_CLIENT_ID = "github-client-id";
  process.env.AUTH_GITHUB_CLIENT_SECRET = "github-client-secret";
}

/**
 * Returns provider that constructs the Better Auth instance.
 * @returns Provider that constructs the Better Auth instance.
 */
export function getAuthProvider() {
  const providers = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    AuthCoreModule,
  ) as any[];
  const optionsProvider = providers.find(
    (item) => item.provide === MODULE_OPTIONS_TOKEN,
  );
  const provider = providers.find((item) => item.provide === AUTH_TOKEN);
  return {
    ...provider,
    useFactory: (...args: unknown[]) => {
      const resolvedOptions = optionsProvider.useFactory(
        args[0],
        new ConfigService(),
      );
      return provider.useFactory(
        resolvedOptions,
        args[1],
        args[2],
        args[3],
        args[4],
        args[5],
        args[6],
      );
    },
  };
}

/** Proxy recording registrations on AuthHandlerMiddleware. */
export interface AuthHandlerProxyMock {
  disableGlobalExcludeRoutes: Mock;
  forRoutes: Mock;
}

/** Proxy recording middleware registrations for routes and ordering. */
export interface MiddlewareProxyMock {
  after: Mock;
  before: Mock;
  dependencies: Mock;
  exclude: Mock;
  forRoutes: Mock;
}

/** Mocked middleware manager returned by createMiddlewareManager. */
export interface MiddlewareManagerMock {
  apply: Mock;
  globalExclude: Mock;
}

/**
 * Returns middleware manager and proxies that record registrations.
 * @returns Middleware manager and proxies that record registrations.
 */
export function createMiddlewareManager(): {
  authProxy: AuthHandlerProxyMock;
  middlewareManager: MiddlewareManagerMock;
  middlewareProxy: MiddlewareProxyMock;
} {
  const authProxy: AuthHandlerProxyMock = {
    disableGlobalExcludeRoutes: vi.fn(),
    forRoutes: vi.fn(),
  };
  const middlewareProxy: MiddlewareProxyMock = {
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
  const middlewareManager: MiddlewareManagerMock = {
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
export async function createAuthModule(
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
