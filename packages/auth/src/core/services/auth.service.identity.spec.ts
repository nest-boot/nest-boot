import { REQUEST, RequestContext, RESPONSE } from "@nest-boot/request-context";

import {
  createAuthServiceApi as createApi,
  createAuthServiceTest,
} from "../../../test/fixtures/auth-service.fixture.js";
import { Session } from "../entities/session.entity.js";
import { User } from "../entities/user.entity.js";
import { AuthService } from "./auth.service.js";

const requestHeaders = vi.hoisted(
  () => new Headers({ cookie: "session=value" }),
);

vi.mock("@nest-boot/request-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@nest-boot/request-context")>()),
  headers: () => requestHeaders,
}));

const createService = (
  api = createApi(),
  socialProviders: { id: string; name: string }[] = [],
) => createAuthServiceTest(requestHeaders, api, socialProviders);

describe("password policy", () => {
  it.each([
    { minLength: 8, maxLength: 128 },
    { minLength: 6, maxLength: 16 },
  ])(
    "exposes the configured policy without authentication: %j",
    async (policy) => {
      const { service, userService, authContextService, api } =
        await createService();
      userService.getPasswordPolicy.mockReturnValue(policy);

      expect(service.getPasswordPolicy()).toBe(policy);
      expect(userService.getPasswordPolicy).toHaveBeenCalledExactlyOnceWith();
      expect(authContextService.assertCanChange).not.toHaveBeenCalled();
      expect(authContextService.adoptSession).not.toHaveBeenCalled();
      for (const method of Object.values(api)) {
        expect(method).not.toHaveBeenCalled();
      }
    },
  );
});

describe("current user identity", () => {
  it.each([
    { name: "signOut", invoke: (service: AuthService) => service.signOut() },
    {
      name: "updateCurrentUser",
      invoke: (service: AuthService) =>
        service.updateCurrentUser({ name: "Updated" }),
    },
    {
      name: "changeCurrentUserEmail",
      invoke: (service: AuthService) =>
        service.changeCurrentUserEmail({ newEmail: "new@example.test" }),
    },
    {
      name: "changeCurrentUserPassword",
      invoke: (service: AuthService) =>
        service.changeCurrentUserPassword({
          currentPassword: "old-password",
          newPassword: "new-password",
        }),
    },
    {
      name: "setCurrentUserPassword",
      invoke: (service: AuthService) =>
        service.setCurrentUserPassword("new-password"),
    },
    {
      name: "verifyCurrentUserPassword",
      invoke: (service: AuthService) =>
        service.verifyCurrentUserPassword("password"),
    },
    {
      name: "deleteCurrentUser",
      invoke: (service: AuthService) => service.deleteCurrentUser(),
    },
    {
      name: "listCurrentUserAccounts",
      invoke: (service: AuthService) => service.listCurrentUserAccounts(),
    },
    {
      name: "linkCurrentUserAccount",
      invoke: (service: AuthService) =>
        service.linkCurrentUserAccount({ provider: "github" }),
    },
    {
      name: "unlinkCurrentUserAccount",
      invoke: (service: AuthService) =>
        service.unlinkCurrentUserAccount({ accountId: "account" }),
    },
    {
      name: "getAccessToken",
      invoke: (service: AuthService) =>
        service.getAccessToken({ accountId: "account" }),
    },
    {
      name: "refreshToken",
      invoke: (service: AuthService) =>
        service.refreshToken({ accountId: "account" }),
    },
    {
      name: "getAccountInfo",
      invoke: (service: AuthService) =>
        service.getAccountInfo({ accountId: "account" }),
    },
  ])(
    "requires the verified session before $name reaches Better Auth",
    async ({ invoke }) => {
      const { service, sessionService, api, authContextService } =
        await createService();
      sessionService.getCurrentSessionHeaders.mockRejectedValue(
        new Error("A user session is required"),
      );
      await expect(invoke(service)).rejects.toThrow(
        "A user session is required",
      );
      for (const operation of Object.values(api)) {
        expect(operation).not.toHaveBeenCalled();
      }
      expect(authContextService.clear).not.toHaveBeenCalled();
    },
  );

  it.each(["sign-up", "sign-in", "social-sign-in"] as const)(
    "validates %s before publishing cookies and adopts the issued identity only once",
    async (operation) => {
      const { service, api, authContextService } = await createService();
      const user = Object.assign(new User(), { id: "issued-user" });
      const token = "issued-session";
      const backend =
        operation === "sign-up"
          ? api.signUpEmail
          : operation === "sign-in"
            ? api.signInEmail
            : api.signInSocial;
      backend.mockResolvedValue({
        response: { token, user: { id: user.id }, redirect: false },
        headers: new Headers({
          "set-cookie": "better-auth.session_token=issued; Path=/",
        }),
      });
      const appendHeader = vi.fn(() => {
        expect(RequestContext.get(User)).toBe(user);
        expect(RequestContext.get(Session)?.token).toBe(token);
      });
      const context = new RequestContext({ type: "http" });
      context.set(REQUEST, { headers: {} });
      context.set(RESPONSE, { appendHeader });
      const signup = {
        email: "new@example.test",
        password: "password",
        name: "New user",
      };
      await RequestContext.run(async () => {
        authContextService.adoptSession.mockRejectedValueOnce(
          new Error("Rejected session"),
        );
        await expect(
          operation === "sign-up"
            ? service.signUp(signup)
            : operation === "sign-in"
              ? service.signIn(signup)
              : service.signInSocial({ provider: "github" }),
        ).rejects.toThrow("Rejected session");
        expect(appendHeader).not.toHaveBeenCalled();
        authContextService.adoptSession.mockImplementation(() => {
          RequestContext.set(User, user);
          RequestContext.set(Session, Object.assign(new Session(), { token }));
          return Promise.resolve(user);
        });
        await (operation === "sign-up"
          ? service.signUpPayload(signup)
          : operation === "sign-in"
            ? service.signInEntity(signup)
            : service.signInSocialEntity({ provider: "github" }));
        expect(appendHeader).toHaveBeenCalledOnce();
        expect(authContextService.adoptSession).toHaveBeenCalledTimes(2);
      }, context);
    },
  );
  it.each(["signOut", "updateCurrentUser", "changeCurrentUserEmail"] as const)(
    "publishes %s identity changes only after a successful response",
    async (method) => {
      const { api, service, authContextService } = await createService();
      const apiMethod =
        method === "signOut"
          ? api.signOut
          : method === "updateCurrentUser"
            ? api.updateUser
            : api.changeEmail;
      const publish =
        method === "signOut"
          ? authContextService.clear
          : authContextService.reloadUser;
      const invoke = () =>
        method === "signOut"
          ? service.signOut()
          : method === "updateCurrentUser"
            ? service.updateCurrentUser({ name: "Updated" })
            : service.changeCurrentUserEmail({ newEmail: "new@example.test" });
      authContextService.assertCanChange.mockImplementationOnce(() => {
        throw new Error("Active transaction");
      });
      await expect(invoke()).rejects.toThrow("Active transaction");
      expect(apiMethod).not.toHaveBeenCalled();
      apiMethod.mockRejectedValueOnce(new Error("Write failed"));
      await expect(invoke()).rejects.toThrow("Write failed");
      expect(publish).not.toHaveBeenCalled();
      apiMethod.mockResolvedValueOnce({
        headers: new Headers(),
        response: { status: false, success: false },
      });
      await expect(invoke()).resolves.toBe(false);
      expect(publish).not.toHaveBeenCalled();
      apiMethod.mockResolvedValueOnce({
        headers: new Headers(),
        response: { status: true, success: true },
      });
      await expect(invoke()).resolves.toBe(true);
      expect(publish).toHaveBeenCalledOnce();
    },
  );

  it.each([
    "sign-in",
    "social-sign-in",
    "sign-up",
    "impersonate",
    "stop-impersonating",
  ] as const)(
    "rejects an active transaction before %s can issue a session or cookie",
    async (operation) => {
      const { service, api, authContextService, userService, sessionService } =
        await createService();
      authContextService.assertCanChange.mockImplementation(() => {
        throw new Error("Active transaction");
      });
      const invoke = () =>
        operation === "sign-in"
          ? service.signInEntity({
              email: "user@example.com",
              password: "password",
            })
          : operation === "social-sign-in"
            ? service.signInSocialEntity({ provider: "github" })
            : operation === "sign-up"
              ? service.signUpPayload({
                  email: "user@example.com",
                  name: "User",
                  password: "password",
                })
              : operation === "impersonate"
                ? service.impersonateUser("other")
                : service.stopImpersonating();
      await expect(invoke()).rejects.toThrow("Active transaction");
      for (const call of [
        api.signInEmail,
        api.signInSocial,
        api.signUpEmail,
        userService.impersonateUser,
        userService.stopImpersonating,
        authContextService.adoptSession,
        sessionService.setSessionCookie,
      ]) {
        expect(call).not.toHaveBeenCalled();
      }
    },
  );

  it("clears identity only when deletion completes, not when verification is requested", async () => {
    const { api, service, authContextService } = await createService();
    authContextService.assertCanChange.mockImplementationOnce(() => {
      throw new Error("Active transaction");
    });
    await expect(service.deleteCurrentUser()).rejects.toThrow(
      "Active transaction",
    );
    expect(api.deleteUser).not.toHaveBeenCalled();
    api.deleteUser.mockRejectedValueOnce(new Error("Delete failed"));
    await expect(service.deleteCurrentUser()).rejects.toThrow("Delete failed");
    for (const response of [
      { success: false, message: "User deleted" },
      { success: true, message: "Verification email sent" },
    ]) {
      api.deleteUser.mockResolvedValueOnce({
        headers: new Headers(),
        response,
      });
      await expect(service.deleteCurrentUser()).resolves.toEqual(response);
      expect(authContextService.clear).not.toHaveBeenCalled();
    }
    api.deleteUser.mockResolvedValueOnce({
      headers: new Headers(),
      response: { success: true, message: "User deleted" },
    });
    await service.deleteCurrentUser({ token: "valid-deletion-token" });
    expect(authContextService.clear).toHaveBeenCalledOnce();
  });

  it("adopts impersonation and restored identities before writing cookies", async () => {
    const { service, userService, sessionService, authContextService } =
      await createService();
    const administrator = Object.assign(new User(), { id: "admin" });
    const target = Object.assign(new User(), { id: "target" });
    const session = Object.assign(new Session(), { token: "impersonated" });
    const restored = Object.assign(new Session(), { token: "restored" });
    userService.impersonateUser.mockResolvedValue({ user: target, session });
    userService.stopImpersonating.mockResolvedValue({
      user: administrator,
      session: restored,
    });
    authContextService.adoptSession.mockImplementation((token) => {
      const user = token === session.token ? target : administrator;
      RequestContext.set(User, user);
      RequestContext.set(Session, token === session.token ? session : restored);
      return Promise.resolve(user);
    });
    sessionService.setSessionCookie.mockImplementation((token) => {
      expect(RequestContext.get(Session)?.token).toBe(token);
      expect(authContextService.adoptSession).toHaveBeenCalledTimes(
        token === session.token ? 1 : 2,
      );
      return Promise.resolve();
    });
    await RequestContext.run(
      async () => {
        RequestContext.set(User, administrator);
        await expect(service.impersonateUser(target.id)).resolves.toBe(target);
        expect(userService.impersonateUser).toHaveBeenCalledWith(
          administrator,
          target.id,
        );
        await expect(service.stopImpersonating()).resolves.toBe(administrator);
        expect(userService.stopImpersonating).toHaveBeenCalledWith(session);
        expect(RequestContext.get(User)).toBe(administrator);
        expect(sessionService.setSessionCookie).toHaveBeenNthCalledWith(
          1,
          session.token,
        );
        expect(sessionService.setSessionCookie).toHaveBeenNthCalledWith(
          2,
          restored.token,
        );
      },
      { type: "test" },
    );
  });

  it("does not adopt a session when stopping impersonation yields none", async () => {
    const { service, userService, sessionService, authContextService } =
      await createService();
    await expect(service.stopImpersonating()).rejects.toThrow(
      "A user session is required",
    );
    expect(userService.stopImpersonating).not.toHaveBeenCalled();
    userService.stopImpersonating.mockResolvedValue(null);
    await RequestContext.run(
      async () => {
        RequestContext.set(Session, new Session());
        await expect(service.stopImpersonating()).resolves.toBeNull();
      },
      { type: "test" },
    );
    expect(authContextService.adoptSession).not.toHaveBeenCalled();
    expect(sessionService.setSessionCookie).not.toHaveBeenCalled();
  });

  it("returns a minimal registration payload without loading or authenticating the user", async () => {
    const { service, em, authContextService } = await createService();
    const user = Object.assign(new User(), {
      id: "created-user",
      roles: ["user"],
    });
    vi.spyOn(service, "signUp").mockResolvedValue({
      token: null,
      user: { id: user.id },
    } as never);
    await RequestContext.run(
      async () => {
        await expect(
          service.signUpPayload({
            email: "new@example.com",
            name: "New",
            password: "password",
          }),
        ).resolves.toEqual({ id: user.id, token: null });
        expect(() => service.getCurrentUser()).toThrow(
          "A user identity is required",
        );
      },
      { type: "test" },
    );
    expect(em.findOneOrFail).not.toHaveBeenCalled();
    expect(authContextService.loadRegisteredUser).not.toHaveBeenCalled();
    expect(authContextService.adoptSession).not.toHaveBeenCalled();
  });

  it("adopts a registration session only when a token was issued", async () => {
    const { service, authContextService, em } = await createService();
    vi.spyOn(service, "signUp").mockResolvedValue({
      token: "issued-token",
      user: { id: "created-user" },
    } as never);
    await expect(
      service.signUpPayload({
        email: "new@example.com",
        name: "New",
        password: "password",
      }),
    ).resolves.toEqual({ id: "created-user", token: "issued-token" });
    expect(authContextService.adoptSession).toHaveBeenCalledWith(
      "issued-token",
    );

    expect(em.findOneOrFail).not.toHaveBeenCalled();
    expect(authContextService.loadRegisteredUser).not.toHaveBeenCalled();
  });

  it("returns application users and adopts only issued sign-in sessions", async () => {
    const { service, authContextService } = await createService();
    const user = Object.assign(new User(), { id: "signed-in-user" });
    vi.spyOn(service, "signIn").mockResolvedValue({
      token: "issued-token",
      user: { id: user.id },
      redirect: false,
      url: null,
    } as never);
    authContextService.adoptSession.mockResolvedValue(user);
    expect(
      (
        await service.signInEntity({
          email: "new@example.com",
          password: "password",
        })
      ).user,
    ).toBe(user);
    expect(authContextService.adoptSession).toHaveBeenCalledWith(
      "issued-token",
    );

    vi.spyOn(service, "signInSocial").mockResolvedValue({
      token: null,
      user: null,
      redirect: true,
      url: "https://example.com/authorize",
    });
    expect(
      (await service.signInSocialEntity({ provider: "test" })).user,
    ).toBeNull();
    expect(authContextService.adoptSession).toHaveBeenCalledOnce();
  });
  it("requires and returns the request's user identity in AuthService", async () => {
    const { service } = await createService();
    expect(() => service.getCurrentUser()).toThrow(
      "A user identity is required",
    );
    await RequestContext.run(
      () => {
        expect(() => service.getCurrentUser()).toThrow(
          "A user identity is required",
        );
        const user = Object.assign(new User(), { id: "user-1" });
        RequestContext.set(User, user);
        expect(service.getCurrentUser()).toBe(user);
      },
      { type: "test" },
    );
  });
});
