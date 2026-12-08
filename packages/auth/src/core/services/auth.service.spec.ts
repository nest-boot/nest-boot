import { REQUEST, RequestContext, RESPONSE } from "@nest-boot/request-context";
import type { Mock } from "vitest";

import { AuthService } from "./auth.service.js";
import type { AuthContextService } from "./auth-context.service.js";
import type { SessionService } from "./session.service.js";
import type { UserService } from "./user.service.js";

const requestHeaders = vi.hoisted(
  () => new Headers({ cookie: "session=value" }),
);

vi.mock("@nest-boot/request-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@nest-boot/request-context")>()),
  headers: () => requestHeaders,
}));

/**
 * Returns mock Better Auth API methods for AuthService unit tests.
 * @returns Mock Better Auth API methods.
 */
function createApi() {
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

/**
 * Creates a self-contained AuthService test harness without Nest module bootstrap.
 * @param api - Mock Better Auth API implementation.
 * @param socialProviders - Configured social OAuth providers.
 * @returns AuthService instance and mocked collaborators.
 */
function createService(
  api = createApi(),
  socialProviders: { id: string; name: string }[] = [],
) {
  const authContextService = {
    assertCanChange: vi.fn(),
    clear: vi.fn(),
    reloadUser: vi.fn(),
    revalidateSession: vi.fn(),
    adoptSession: vi.fn(),
    loadRegisteredUser: vi.fn(),
  };
  const userService = {
    getPasswordPolicy: vi.fn(),
  };
  const sessionService = {
    getCurrentSessionHeaders: vi.fn().mockResolvedValue(requestHeaders),
  };
  return Promise.resolve({
    api,
    authContextService,
    sessionService,
    userService,
    service: new AuthService(
      {
        $context: Promise.resolve({ socialProviders }),
        api,
      },
      authContextService as unknown as AuthContextService,
      userService as unknown as UserService,
      sessionService as unknown as SessionService,
    ),
  });
}

/**
 * Returns callback result and the spy recording response headers.
 * @param callback - Work to execute in the supplied context.
 * @returns Callback result and the spy recording response headers.
 */
async function withResponse<T>(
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

describe("AuthService", () => {
  it("lists the configured social and generic OAuth providers", async () => {
    const { service } = await createService(createApi(), [
      { id: "github", name: "GitHub" },
      { id: "company", name: "Company SSO" },
    ]);

    await expect(service.listSocialProviders()).resolves.toEqual([
      { id: "github", name: "GitHub" },
      { id: "company", name: "Company SSO" },
    ]);
  });

  it("signs up with email and password through the internal auth adapter", async () => {
    const { api, service } = await createService();
    const options = {
      callbackURL: "/verify-email",
      email: "alice@example.com",
      name: "Alice",
      password: "password",
      plan: "starter",
      rememberMe: false,
    };
    const result = {
      token: null,
      user: {
        createdAt: new Date("2026-01-01"),
        email: options.email,
        emailVerified: false,
        id: "user-1",
        name: options.name,
        plan: options.plan,
        updatedAt: new Date("2026-01-01"),
      },
    };
    api.signUpEmail.mockResolvedValue({
      headers: new Headers(),
      response: result,
    });

    await expect(service.signUp(options)).resolves.toBe(result);
    expect(api.signUpEmail).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("signs in with email and password and normalizes an absent URL", async () => {
    const { api, service } = await createService();
    const options = {
      email: "alice@example.com",
      password: "password",
      rememberMe: true,
    };
    api.signInEmail.mockResolvedValue({
      headers: new Headers(),
      response: {
        redirect: false,
        token: "session-token",
        user: {
          createdAt: new Date("2026-01-01"),
          email: options.email,
          emailVerified: true,
          id: "user-1",
          name: "Alice",
          updatedAt: new Date("2026-01-01"),
        },
      },
    });

    await expect(service.signIn(options)).resolves.toEqual({
      redirect: false,
      token: "session-token",
      url: null,
      user: expect.objectContaining({ id: "user-1" }),
    });
    expect(api.signInEmail).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("applies every sign-in cookie to the current HTTP response", async () => {
    const { api, service } = await createService();
    const responseHeaders = new Headers();
    responseHeaders.append("set-cookie", "session=value; Path=/");
    responseHeaders.append("set-cookie", "session-data=value; Path=/");
    const options = {
      email: "alice@example.com",
      password: "password",
    };
    api.signInEmail.mockResolvedValue({
      headers: responseHeaders,
      response: {
        redirect: false,
        token: "session-token",
        user: {
          createdAt: new Date("2026-01-01"),
          email: options.email,
          emailVerified: true,
          id: "user-1",
          name: "Alice",
          updatedAt: new Date("2026-01-01"),
        },
      },
    });

    const { appendHeader, result: actual } = await withResponse(() =>
      service.signIn(options),
    );

    expect(actual).toEqual(expect.objectContaining({ url: null }));
    expect(appendHeader).toHaveBeenNthCalledWith(
      1,
      "Set-Cookie",
      "session=value; Path=/",
    );
    expect(appendHeader).toHaveBeenNthCalledWith(
      2,
      "Set-Cookie",
      "session-data=value; Path=/",
    );
    expect(api.signInEmail).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("rejects response cookies outside an HTTP response context", async () => {
    const { api, service } = await createService();
    api.signInEmail.mockResolvedValue({
      headers: new Headers({ "set-cookie": "session=value" }),
      response: {
        redirect: false,
        token: "session-token",
        user: {
          createdAt: new Date("2026-01-01"),
          email: "alice@example.com",
          emailVerified: true,
          id: "user-1",
          name: "Alice",
          updatedAt: new Date("2026-01-01"),
        },
      },
    });

    await expect(
      service.signIn({
        email: "alice@example.com",
        password: "password",
      }),
    ).rejects.toThrow(
      "cookies() is only available within an HTTP request context",
    );
  });

  it("starts a social sign-in flow and normalizes redirect results", async () => {
    const { api, service } = await createService();
    const options = {
      callbackURL: "https://app.example.com",
      disableRedirect: true,
      provider: "company",
    };
    api.signInSocial.mockResolvedValue({
      headers: new Headers(),
      response: {
        redirect: true,
        url: "https://identity.example.com/authorize",
      },
    });

    await expect(service.signInSocial(options)).resolves.toEqual({
      redirect: true,
      token: null,
      url: "https://identity.example.com/authorize",
      user: null,
    });
    expect(api.signInSocial).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("applies social sign-in cookies and normalizes direct-token results", async () => {
    const { api, service } = await createService();
    const responseHeaders = new Headers({
      "set-cookie": "session=value; Path=/",
    });
    const options = { provider: "github" };
    const user = {
      createdAt: new Date("2026-01-01"),
      email: "alice@example.com",
      emailVerified: true,
      id: "user-1",
      name: "Alice",
      updatedAt: new Date("2026-01-01"),
    };
    api.signInSocial.mockResolvedValue({
      headers: responseHeaders,
      response: {
        redirect: false,
        token: "session-token",
        user,
      },
    });

    const { appendHeader, result } = await withResponse(() =>
      service.signInSocial(options),
    );

    expect(result).toEqual({
      redirect: false,
      token: "session-token",
      url: null,
      user,
    });
    expect(appendHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      "session=value; Path=/",
    );
    expect(api.signInSocial).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("signs out the session represented by the request headers", async () => {
    const { api, service } = await createService();
    api.signOut.mockResolvedValue({
      headers: new Headers(),
      response: { success: true },
    });

    await expect(service.signOut()).resolves.toBe(true);
    expect(api.signOut).toHaveBeenCalledWith({
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("sends an email verification link", async () => {
    const { api, service } = await createService();
    const options = {
      callbackURL: "/account",
      email: "alice@example.com",
    };
    api.sendVerificationEmail.mockResolvedValue({ status: true });

    await expect(service.sendVerificationEmail(options)).resolves.toBe(true);
    expect(api.sendVerificationEmail).toHaveBeenCalledWith({ body: options });
  });

  it("requests a password reset without revealing whether the user exists", async () => {
    const { api, service } = await createService();
    const options = {
      email: "alice@example.com",
      redirectTo: "/reset-password",
    };
    const result = {
      message:
        "If this email exists in our system, check your email for the reset link",
      status: true,
    };
    api.requestPasswordReset.mockResolvedValue(result);

    await expect(service.requestPasswordReset(options)).resolves.toBe(result);
    expect(api.requestPasswordReset).toHaveBeenCalledWith({ body: options });
  });

  it("resets a password with a reset token", async () => {
    const { api, service, authContextService } = await createService();
    const options = {
      newPassword: "new-password",
      token: "reset-token",
    };
    api.resetPassword.mockResolvedValue({ status: true });

    await expect(service.resetPassword(options)).resolves.toBe(true);
    expect(api.resetPassword).toHaveBeenCalledWith({ body: options });
    expect(authContextService.revalidateSession).toHaveBeenCalledOnce();
    authContextService.revalidateSession.mockClear();
    api.resetPassword.mockResolvedValueOnce({ status: false });
    await expect(service.resetPassword(options)).resolves.toBe(false);
    expect(authContextService.revalidateSession).not.toHaveBeenCalled();
    api.resetPassword.mockRejectedValueOnce(new Error("Invalid reset token"));
    await expect(service.resetPassword(options)).rejects.toThrow(
      "Invalid reset token",
    );
    expect(authContextService.revalidateSession).not.toHaveBeenCalled();
    api.resetPassword.mockClear();
    authContextService.assertCanChange.mockImplementationOnce(() => {
      throw new Error("Active transaction");
    });
    await expect(service.resetPassword(options)).rejects.toThrow(
      "Active transaction",
    );
    expect(api.resetPassword).not.toHaveBeenCalled();
  });

  it("verifies the authenticated user's credential password", async () => {
    const { api, service } = await createService();
    api.verifyPassword.mockResolvedValue({ status: true });

    await expect(service.verifyCurrentUserPassword("password")).resolves.toBe(
      true,
    );
    expect(api.verifyPassword).toHaveBeenCalledWith({
      body: { password: "password" },
      headers: requestHeaders,
    });
  });

  it("updates the current user without exposing the Better Auth API", async () => {
    const { api, service } = await createService();
    api.updateUser.mockResolvedValue({
      headers: new Headers(),
      response: { status: true },
    });
    const options = { image: null, name: "Alice", timezone: "UTC" };

    await expect(service.updateCurrentUser(options)).resolves.toBe(true);
    expect(api.updateUser).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
    expect("api" in service).toBe(false);
  });

  it("applies refreshed session cookies when updating the current user", async () => {
    const { api, service } = await createService();
    const responseHeaders = new Headers({
      "set-cookie": "better-auth.session_data=updated; Path=/",
    });
    const options = { name: "Alice" };
    api.updateUser.mockResolvedValue({
      headers: responseHeaders,
      response: { status: true },
    });

    const { appendHeader, result } = await withResponse(() =>
      service.updateCurrentUser(options),
    );
    expect(result).toBe(true);
    expect(appendHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      "better-auth.session_data=updated; Path=/",
    );
    expect(api.updateUser).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("changes the current user's email", async () => {
    const { api, service } = await createService();
    api.changeEmail.mockResolvedValue({
      headers: new Headers(),
      response: { status: true },
    });
    const options = {
      callbackURL: "/account",
      newEmail: "next@example.com",
    };

    await expect(service.changeCurrentUserEmail(options)).resolves.toBe(true);
    expect(api.changeEmail).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("applies refreshed session cookies during an email change", async () => {
    const { api, service } = await createService();
    const responseHeaders = new Headers({
      "set-cookie": "session_data=updated; Path=/; HttpOnly",
    });
    const options = {
      callbackURL: "/user?emailChanged=true",
      newEmail: "next@example.com",
    };
    api.changeEmail.mockResolvedValue({
      headers: responseHeaders,
      response: { status: true },
    });

    const { appendHeader, result } = await withResponse(() =>
      service.changeCurrentUserEmail(options),
    );
    expect(result).toBe(true);
    expect(appendHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      "session_data=updated; Path=/; HttpOnly",
    );
    expect(api.changeEmail).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("adopts the replacement password-change session before returning its token", async () => {
    const { api, service, authContextService } = await createService();
    api.changePassword.mockResolvedValue({
      headers: new Headers(),
      response: {
        token: "replacement-token",
        user: { id: "user-1" },
      },
    });
    const options = {
      currentPassword: "old-password",
      newPassword: "new-password",
      revokeOtherSessions: true,
    };

    await expect(service.changeCurrentUserPassword(options)).resolves.toEqual({
      token: "replacement-token",
    });
    expect(api.changePassword).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
    expect(authContextService.assertCanChange).toHaveBeenCalledBefore(
      api.changePassword,
    );
    expect(authContextService.adoptSession).toHaveBeenCalledWith(
      "replacement-token",
    );

    expect(authContextService.clear).not.toHaveBeenCalled();
  });

  it.each([false, undefined])(
    "keeps the current identity when password changes do not rotate sessions (%s)",
    async (revokeOtherSessions) => {
      const { api, service, authContextService } = await createService();
      api.changePassword.mockResolvedValue({
        headers: new Headers(),
        response: { token: null },
      });
      await expect(
        service.changeCurrentUserPassword({
          currentPassword: "old-password",
          newPassword: "new-password",
          revokeOtherSessions,
        }),
      ).resolves.toEqual({ token: null });
      expect(authContextService.adoptSession).not.toHaveBeenCalled();
      expect(authContextService.clear).not.toHaveBeenCalled();
    },
  );

  it("clears authentication if replacement identity synchronization fails", async () => {
    const { api, service, authContextService } = await createService();
    api.changePassword.mockResolvedValue({
      headers: new Headers(),
      response: { token: "replacement-token" },
    });
    const failure = new Error("Synchronization failed");
    authContextService.adoptSession.mockRejectedValue(failure);
    await expect(
      service.changeCurrentUserPassword({
        currentPassword: "old-password",
        newPassword: "new-password",
        revokeOtherSessions: true,
      }),
    ).rejects.toBe(failure);
    expect(authContextService.clear).toHaveBeenCalledOnce();
  });

  it("rejects transactional rotation and preserves identity when the password change fails", async () => {
    const { api, service, authContextService } = await createService();
    const options = {
      currentPassword: "old-password",
      newPassword: "new-password",
      revokeOtherSessions: true,
    };
    authContextService.assertCanChange.mockImplementationOnce(() => {
      throw new Error("Active transaction");
    });
    await expect(service.changeCurrentUserPassword(options)).rejects.toThrow(
      "Active transaction",
    );
    expect(api.changePassword).not.toHaveBeenCalled();
    api.changePassword.mockRejectedValueOnce(new Error("Invalid password"));
    await expect(service.changeCurrentUserPassword(options)).rejects.toThrow(
      "Invalid password",
    );
    expect(authContextService.adoptSession).not.toHaveBeenCalled();
    expect(authContextService.clear).not.toHaveBeenCalled();
  });

  it("applies the replacement session cookie after a password change", async () => {
    const { api, service } = await createService();
    const responseHeaders = new Headers({
      "set-cookie": "session=replacement; Path=/; HttpOnly",
    });
    const options = {
      currentPassword: "old-password",
      newPassword: "new-password",
      revokeOtherSessions: true,
    };
    api.changePassword.mockResolvedValue({
      headers: responseHeaders,
      response: { token: "replacement-token", user: { id: "user-1" } },
    });

    const { appendHeader, result } = await withResponse(() =>
      service.changeCurrentUserPassword(options),
    );
    expect(result).toEqual({ token: "replacement-token" });
    expect(appendHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      "session=replacement; Path=/; HttpOnly",
    );
    expect(api.changePassword).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("adds a password to an account without credentials", async () => {
    const { api, service } = await createService();
    api.setPassword.mockResolvedValue({ status: true });

    await expect(service.setCurrentUserPassword("new-password")).resolves.toBe(
      true,
    );
    expect(api.setPassword).toHaveBeenCalledWith({
      body: { newPassword: "new-password" },
      headers: requestHeaders,
    });
  });

  it("requests user deletion with empty default options", async () => {
    const { api, service } = await createService();
    api.deleteUser.mockResolvedValue({
      headers: new Headers(),
      response: {
        message: "User deleted",
        success: true,
      },
    });

    await expect(service.deleteCurrentUser()).resolves.toEqual({
      message: "User deleted",
      success: true,
    });
    expect(api.deleteUser).toHaveBeenCalledWith({
      body: {},
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("applies cookie removal headers after deleting the current user", async () => {
    const { api, service } = await createService();
    const responseHeaders = new Headers({
      "set-cookie": "better-auth.session_token=; Max-Age=0; Path=/",
    });
    const response = { message: "User deleted", success: true };
    api.deleteUser.mockResolvedValue({ headers: responseHeaders, response });

    const { appendHeader, result } = await withResponse(() =>
      service.deleteCurrentUser({}),
    );
    expect(result).toEqual(response);
    expect(appendHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      "better-auth.session_token=; Max-Age=0; Path=/",
    );
    expect(api.deleteUser).toHaveBeenCalledWith({
      body: {},
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("lists safe linked-account summaries", async () => {
    const { api, service } = await createService();
    const accounts = [
      {
        accountId: "provider-user",
        createdAt: new Date("2026-01-01"),
        id: "account-1",
        issuer: "local:oauth:github",
        providerId: "github",
        scopes: ["user:email"],
        updatedAt: new Date("2026-01-02"),
        userId: "user-1",
      },
    ];
    api.listUserAccounts.mockResolvedValue(accounts);

    await expect(service.listCurrentUserAccounts()).resolves.toBe(accounts);
    expect(api.listUserAccounts).toHaveBeenCalledWith({
      headers: requestHeaders,
    });
  });

  it("starts a social account-linking flow", async () => {
    const { api, service } = await createService();
    const options = {
      callbackURL: "/user/security",
      disableRedirect: true,
      provider: "oidc",
      scopes: ["openid", "profile"],
    };
    const result = {
      redirect: true,
      url: "https://identity.example.com/authorize",
    };
    api.linkSocialAccount.mockResolvedValue({
      headers: new Headers(),
      response: result,
    });

    await expect(service.linkCurrentUserAccount(options)).resolves.toBe(result);
    expect(api.linkSocialAccount).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("applies account-linking state cookies", async () => {
    const { api, service } = await createService();
    const options = {
      callbackURL: "/user/security",
      disableRedirect: true,
      provider: "company",
    };
    const headers = new Headers({
      "set-cookie": "oauth-state=value; Path=/",
    });
    const response = {
      redirect: false,
      url: "https://identity.example.com/authorize",
    };
    api.linkSocialAccount.mockResolvedValue({ headers, response });

    const { appendHeader, result } = await withResponse(() =>
      service.linkCurrentUserAccount(options),
    );
    expect(result).toEqual(response);
    expect(appendHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      "oauth-state=value; Path=/",
    );
    expect(api.linkSocialAccount).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
      returnHeaders: true,
    });
  });

  it("unlinks an account", async () => {
    const { api, service } = await createService();
    api.unlinkAccount.mockResolvedValue({ status: true });
    const options = { accountId: "account-1" };

    await expect(service.unlinkCurrentUserAccount(options)).resolves.toBe(true);
    expect(api.unlinkAccount).toHaveBeenCalledWith({
      body: options,
      headers: requestHeaders,
    });
  });

  it("gets and normalizes a provider access token", async () => {
    const { api, service } = await createService();
    api.getAccessToken.mockResolvedValue({
      accessToken: "access-token",
      scopes: ["openid", "profile"],
    });

    await expect(
      service.getAccessToken({ accountId: "account-1" }),
    ).resolves.toEqual({
      accessToken: "access-token",
      accessTokenExpiresAt: null,
      idToken: null,
      scopes: ["openid", "profile"],
    });
    expect(api.getAccessToken).toHaveBeenCalledWith({
      body: { accountId: "account-1" },
      headers: requestHeaders,
    });
  });

  it("refreshes and normalizes provider credentials", async () => {
    const { api, service } = await createService();
    api.refreshToken.mockResolvedValue({
      accountId: "account-1",
      providerId: "oidc",
      refreshToken: "refresh-token",
    });

    await expect(
      service.refreshToken({ accountId: "account-1" }),
    ).resolves.toEqual({
      accessToken: null,
      accessTokenExpiresAt: null,
      accountId: "account-1",
      idToken: null,
      providerId: "oidc",
      refreshToken: "refresh-token",
      refreshTokenExpiresAt: null,
      scope: null,
    });
  });

  it("returns provider account information", async () => {
    const { api, service } = await createService();
    const result = {
      account: {
        accountId: "provider-user",
        id: "account-1",
        issuer: "https://issuer.example.com",
        providerId: "oidc",
      },
      data: { tenant: "acme" },
      user: { emailVerified: true, name: "Alice" },
    };
    api.accountInfo.mockResolvedValue(result);

    await expect(
      service.getAccountInfo({ accountId: "account-1" }),
    ).resolves.toBe(result);
    expect(api.accountInfo).toHaveBeenCalledWith({
      headers: requestHeaders,
      query: { accountId: "account-1" },
    });
  });
});
