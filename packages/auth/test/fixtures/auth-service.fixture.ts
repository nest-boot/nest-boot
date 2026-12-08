import { EntityManager } from "@mikro-orm/core";
import { REQUEST, RequestContext, RESPONSE } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";
import { type Mock, vi } from "vitest";

import { MODULE_OPTIONS_TOKEN } from "../../src/auth.constants.js";
import { AUTH_TOKEN } from "../../src/core/constants/auth.constants.js";
import { User } from "../../src/core/entities/user.entity.js";
import { AuthService } from "../../src/core/services/auth.service.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import { SessionService } from "../../src/core/services/session.service.js";
import { UserService } from "../../src/core/services/user.service.js";

/** Mock Better Auth API methods exposed for auth service tests. */
export interface AuthServiceApiMock {
  accountInfo: Mock;
  changeEmail: Mock;
  changePassword: Mock;
  deleteUser: Mock;
  getAccessToken: Mock;
  listUserAccounts: Mock;
  linkSocialAccount: Mock;
  refreshToken: Mock;
  requestPasswordReset: Mock;
  resetPassword: Mock;
  sendVerificationEmail: Mock;
  setPassword: Mock;
  signInEmail: Mock;
  signInSocial: Mock;
  signOut: Mock;
  signUpEmail: Mock;
  unlinkAccount: Mock;
  updateUser: Mock;
  verifyPassword: Mock;
}

/**
 * Returns mock Better Auth API methods.
 * @returns Mock Better Auth API methods.
 */
export function createAuthServiceApi(): AuthServiceApiMock {
  return {
    accountInfo: vi.fn(),
    changeEmail: vi.fn(),
    changePassword: vi.fn(),
    deleteUser: vi.fn(),
    getAccessToken: vi.fn(),
    listUserAccounts: vi.fn(),
    linkSocialAccount: vi.fn(),
    refreshToken: vi.fn(),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
    sendVerificationEmail: vi.fn(),
    setPassword: vi.fn(),
    signInEmail: vi.fn(),
    signInSocial: vi.fn(),
    signOut: vi.fn(),
    signUpEmail: vi.fn(),
    unlinkAccount: vi.fn(),
    updateUser: vi.fn(),
    verifyPassword: vi.fn(),
  };
}

/** Mocked auth service harness returned by createAuthServiceTest. */
export interface AuthServiceTestHarness {
  em: {
    getContext: Mock;
    getSessionContext: Mock;
    findOneOrFail: Mock;
  };
  authContextService: {
    assertCanChange: Mock;
    clear: Mock;
    reloadUser: Mock;
    revalidateSession: Mock;
    adoptSession: Mock;
    loadRegisteredUser: Mock;
  };
  userService: {
    getPasswordPolicy: Mock;
    impersonateUser: Mock;
    stopImpersonating: Mock;
  };
  sessionService: {
    setSessionCookie: Mock;
    getCurrentSessionHeaders: Mock;
  };
  api: AuthServiceApiMock;
  service: AuthService;
}

/**
 * Returns test service and its mocked dependencies.
 * @param requestHeaders - Headers resolved from the mocked request context.
 * @param api - Better Auth API implementation.
 * @param socialProviders - Social providers exposed by the fixture.
 * @returns Test service and its mocked dependencies.
 */
export async function createAuthServiceTest(
  requestHeaders: Headers,
  api: AuthServiceApiMock = createAuthServiceApi(),
  socialProviders: { id: string; name: string }[] = [],
): Promise<AuthServiceTestHarness> {
  const em = {
    getContext: vi.fn().mockReturnThis(),
    getSessionContext: vi.fn(),
    findOneOrFail: vi.fn(),
  };
  const authContextService = {
    assertCanChange: vi.fn(),
    clear: vi.fn(),
    reloadUser: vi.fn(),
    revalidateSession: vi.fn(),
    adoptSession: vi.fn(),
    loadRegisteredUser: vi.fn((id: string) => em.findOneOrFail(User, { id })),
  };
  const userService = {
    getPasswordPolicy: vi.fn(),
    impersonateUser: vi.fn(),
    stopImpersonating: vi.fn(),
  };
  const sessionService = {
    setSessionCookie: vi.fn(),
    getCurrentSessionHeaders: vi.fn().mockResolvedValue(requestHeaders),
  };
  const moduleRef = await Test.createTestingModule({
    providers: [
      AuthService,
      { provide: UserService, useValue: userService },
      { provide: SessionService, useValue: sessionService },
      { provide: EntityManager, useValue: em },
      {
        provide: MODULE_OPTIONS_TOKEN,
        useValue: {},
      },
      { provide: AuthContextService, useValue: authContextService },
      {
        provide: AUTH_TOKEN,
        useValue: {
          $context: Promise.resolve({
            socialProviders,
          }),
          api,
        },
      },
    ],
  }).compile();

  return {
    em,
    authContextService,
    userService,
    sessionService,
    api,
    service: moduleRef.get(AuthService),
  };
}

/**
 * Returns callback result and the spy recording response headers.
 * @param callback - Work to execute in the supplied context.
 * @returns Callback result and the spy recording response headers.
 */
export async function withAuthServiceResponse<T>(
  callback: () => Promise<T>,
): Promise<{ appendHeader: Mock; result: T }> {
  const appendHeader: Mock = vi.fn();
  const context = new RequestContext({ type: "http" });
  context.set(REQUEST, { headers: {} });
  context.set(RESPONSE, { appendHeader });

  return {
    appendHeader,
    result: await RequestContext.run(callback, context),
  };
}
