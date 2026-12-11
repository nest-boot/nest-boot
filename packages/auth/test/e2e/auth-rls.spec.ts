import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { EntityManager } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/pglite";
import { REQUEST, RequestContext, RESPONSE } from "@nest-boot/request-context";
import { type FactoryProvider, ForbiddenException } from "@nestjs/common";
import type { Request } from "express";

import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { AuthCoreModule } from "../../src/auth-core.module.js";
import { mikroOrmAdapter } from "../../src/core/adapters/utils/mikro-orm-adapter.util.js";
import { AUTH_TOKEN } from "../../src/core/constants/auth.constants.js";
import { UserDeletionService } from "../../src/core/services/user-deletion.service.js";
import { createAuthInstance } from "../../src/core/utils/create-auth-instance.util.js";
import {
  Account,
  AuthMiddleware,
  type AuthModuleOptions,
  AuthService,
  can,
  Session,
  SessionService,
  User,
  Verification,
  Workspace,
  WorkspaceService,
} from "../../src/index.js";
import {
  createTestAuthContext,
  stageIdentity,
} from "../fixtures/auth-context.fixture.js";
import { createAuthRlsOrm } from "../fixtures/auth-rls.fixture.js";
import { withAuthTestFeatures } from "../fixtures/enabled-auth-features.fixture.js";
import { createTestAdminUserService } from "../fixtures/management-services.fixture.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";

describe("Auth services and native RLS boundaries", () => {
  let orm: MikroORM;
  beforeAll(async () => {
    orm = await createAuthRlsOrm();
  });
  afterAll(async () => {
    await orm?.close();
  });

  it("binds self-service to a newly signed-in session instead of stale request cookies", async () => {
    const options = withAuthTestFeatures({
      baseURL: "http://localhost:4100",
      secret: "session-binding-integration-secret-long-enough",
      session: { cookieCache: { enabled: true } },
      emailAndPassword: {
        enabled: true,
        requireEmailVerification: false,
        password: {
          hash: (value) => Promise.resolve(`test:${value}`),
          verify: ({ hash, password }) =>
            Promise.resolve(hash === `test:${password}`),
        },
      },
    });
    const admin = orm.em.fork();
    const backend = createAuthInstance(
      options,
      orm,
      { sendMail: vi.fn() } as never,
      {} as never,
      new UserDeletionService(testRepositories(admin).user, admin),
      createTestAuthContext(orm.em, options),
    );
    const firstEmail = `${randomUUID()}@example.test`;
    const secondEmail = `${randomUUID()}@example.test`;
    const first = await backend.api.signUpEmail({
      body: {
        email: firstEmail,
        name: "First user",
        password: "first-password",
      },
      returnHeaders: true,
    });
    const second = await backend.api.signUpEmail({
      body: {
        email: secondEmail,
        name: "Second user",
        password: "second-password",
      },
    });
    assert(first.response.token);
    const cookie = first.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .concat([
        "better-auth.session_data.0=stale",
        "better-auth.session_data.1=stale",
      ])
      .join("; ");
    const firstUser = await admin.findOneOrFail(User, first.response.user.id);
    const firstSession = await admin.findOneOrFail(Session, {
      token: first.response.token,
    });
    const em = orm.em.fork();
    const authContext = createTestAuthContext(em, options);
    const sessions = new SessionService(
      testRepositories(em).session,
      testRepositories(em).user,
      backend,
      em,
      authContext,
    );
    const middleware = new AuthMiddleware(
      options,
      sessions,
      {} as never,
      authContext,
    );
    const service = new AuthService(
      backend,
      authContext,
      {} as never,
      sessions,
    );
    const request = {
      headers: {
        cookie,
        origin: options.baseURL,
        authorization: "Bearer unrelated-api-key",
      },
    };
    const publishedIdentities: (string | null)[] = [];
    const publishedCookies: string[] = [];
    const context = new RequestContext({ type: "http" });
    context.set(REQUEST, request);
    context.set(RESPONSE, {
      appendHeader: (_name: string, value: string) => {
        publishedIdentities.push(RequestContext.get(User)?.id ?? null);
        publishedCookies.push(value);
      },
    });
    try {
      await RequestContext.run(async () => {
        RequestContext.set(EntityManager, em);
        await middleware.use(request as Request, {} as never, (error) => {
          if (error) {
            throw error;
          }
        });
        expect(RequestContext.get(User)?.id).toBe(firstUser.id);
        const signedIn = await service.signInEntity({
          email: secondEmail,
          password: "second-password",
        });
        expect(signedIn.user.id).toBe(second.user.id);
        expect(publishedIdentities.length).toBeGreaterThan(0);
        expect(publishedIdentities.every((id) => id === second.user.id)).toBe(
          true,
        );
        const projected = await backend.api.getSession({
          headers: await sessions.getCurrentSessionHeaders(),
          returnHeaders: true,
        });
        expect(projected.response?.user.id).toBe(second.user.id);
        await expect(
          service.verifyCurrentUserPassword("second-password"),
        ).resolves.toBe(true);
        publishedCookies.length = 0;
        await expect(
          service.updateCurrentUser({ name: "Updated second user" }),
        ).resolves.toBe(true);
        expect(publishedCookies).toEqual(
          expect.arrayContaining([
            expect.stringMatching(/^better-auth\.session_data\.0=;.*Max-Age=0/),
            expect.stringMatching(/^better-auth\.session_data\.1=;.*Max-Age=0/),
          ]),
        );
        expect(
          (await admin.findOneOrFail(User, second.user.id, { refresh: true }))
            .name,
        ).toBe("Updated second user");
        expect(
          (await admin.findOneOrFail(User, firstUser.id, { refresh: true }))
            .name,
        ).toBe("First user");
        const listed = await sessions.listCurrentUserSessions();
        expect(listed.length).toBeGreaterThan(0);
        expect(
          listed.every((session) => session.user.id === second.user.id),
        ).toBe(true);
        await expect(sessions.revokeCurrentUserSessions()).resolves.toBe(true);
        expect(RequestContext.get(Session)).toBeUndefined();
        expect(await admin.count(Session, { id: firstSession.id })).toBe(1);
        expect(await admin.count(Session, { user: second.user.id })).toBe(0);
        stageIdentity({
          user: signedIn.user,
          session: null,
          apiKey: Object.assign(new ApiKey(), {
            user: signedIn.user,
            permissions: [],
          }),
        });
        await expect(
          service.updateCurrentUser({
            name: "Must not change the cookie owner",
          }),
        ).rejects.toThrow(ForbiddenException);
        await expect(sessions.listCurrentUserSessions()).rejects.toThrow(
          ForbiddenException,
        );
        expect(
          (await admin.findOneOrFail(User, firstUser.id, { refresh: true }))
            .name,
        ).toBe("First user");
        expect(request.headers.cookie).toBe(cookie);
      }, context);
    } finally {
      await admin.nativeDelete(User, { id: [firstUser.id, second.user.id] });
    }
  });

  it.each([false, true])(
    "revalidates request identity after a real password reset (revoke=%s)",
    async (revoke) => {
      interface ResetBackend {
        api: {
          signUpEmail(options: {
            body: {
              name: string;
              email: string;
              password: string;
            };
          }): Promise<{
            user: {
              id: string;
            };
            token: string | null;
          }>;
          requestPasswordReset(options: {
            body: {
              email: string;
            };
          }): Promise<unknown>;
          resetPassword(options: {
            body: {
              token: string;
              newPassword: string;
            };
          }): Promise<{
            status: boolean;
          }>;
        };
      }
      let resetToken = "";
      const options: AuthModuleOptions = {
        features: { workspace: true },
        baseURL: "http://localhost:4100",
        secret: "password-reset-integration-secret-long-enough",
        emailAndPassword: {
          enabled: true,
          requireEmailVerification: false,
          revokeSessionsOnPasswordReset: revoke,
          sendResetPassword: ({ token }) => {
            resetToken = token;
            return Promise.resolve();
          },
          password: {
            hash: (value) => Promise.resolve(`test:${value}`),
            verify: ({ hash, password }) =>
              Promise.resolve(hash === `test:${password}`),
          },
        },
      };
      const providers = Reflect.getMetadata(
        "providers",
        AuthCoreModule,
      ) as FactoryProvider<ResetBackend>[];
      const factory = providers.find(
        (provider) => provider.provide === AUTH_TOKEN,
      );
      const admin = orm.em.fork();
      assert(factory);
      const backend = factory.useFactory(
        options,
        orm,
        { sendMail: vi.fn() },
        {},
        new UserDeletionService(testRepositories(admin).user, admin),
        createTestAuthContext(orm?.em, options),
      ) as ResetBackend;
      const email = `${randomUUID()}@example.test`;
      const signedUp = await backend.api.signUpEmail({
        body: { name: "Reset actor", email, password: "old-password" },
      });
      try {
        const user = await admin.findOneOrFail(User, signedUp.user.id);
        const session = await admin.findOneOrFail(Session, {
          token: signedUp.token,
        });
        await backend.api.requestPasswordReset({ body: { email } });
        expect(resetToken).not.toBe("");
        const em = orm.em.fork({
          session: {
            role: "authenticated",
            variables: { "app.auth.user.id": user.id },
          },
        });
        const sessions = new SessionService(
          testRepositories(em).session,
          testRepositories(em).user,
          backend,
          em,
          createTestAuthContext(em, {}),
        );
        const service = new AuthService(
          backend,
          createTestAuthContext(em, withAuthTestFeatures(options)),
          {} as never,
          sessions,
        );
        await RequestContext.run(
          async () => {
            stageIdentity({ user, session });
            createTestAuthContext(
              undefined,
              withAuthTestFeatures(options),
            ).refresh();
            await expect(
              service.resetPassword({
                token: resetToken,
                newPassword: "new-password",
              }),
            ).resolves.toBe(true);
            expect(await admin.count(Session, { user })).toBe(revoke ? 0 : 1);
            expect(RequestContext.get(Session)).toBe(
              revoke ? undefined : session,
            );
            expect(RequestContext.get(User)).toBe(revoke ? undefined : user);
            if (revoke) {
              expect(() => can("create", Workspace)).toThrow(
                ForbiddenException,
              );
            } else {
              expect(can("create", Workspace)).toBe(true);
            }
            expect(em.getSessionContext()?.role).toBe(
              revoke ? "anonymous" : "authenticated",
            );
            if (revoke) {
              await expect(
                new WorkspaceService(
                  testRepositories(em).workspace,
                  testRepositories(em).workspaceMember,
                  em,
                  options,
                  createTestAuthContext(em, options),
                ).createWorkspace(user, {
                  name: "Denied after reset",
                  slug: "denied-after-reset",
                }),
              ).rejects.toThrow(ForbiddenException);
            }
          },
          { type: "test" },
        );
      } finally {
        await admin.nativeDelete(User, signedUp.user.id);
      }
    },
  );

  it.each(["before", "after"] as const)(
    "publishes deletion revocation only after commit when the %s hook fails",
    async (phase) => {
      const hookError = new Error(`${phase} deletion hook failed`);
      const options: AuthModuleOptions = {
        features: { workspace: true },
        baseURL: "http://localhost:4100",
        secret: "delete-hook-integration-secret-long-enough",
        emailAndPassword: {
          enabled: true,
          requireEmailVerification: false,
          password: {
            hash: (value) => Promise.resolve(`test:${value}`),
            verify: ({ hash, password }) =>
              Promise.resolve(hash === `test:${password}`),
          },
        },
        user: {
          deleteUser: {
            enabled: true,
            [phase === "before" ? "beforeDelete" : "afterDelete"]: () => {
              throw hookError;
            },
          },
        },
      };
      const admin = orm.em.fork();
      const em = orm.em.fork({ session: { role: "anonymous" } });
      const factory = (
        Reflect.getMetadata("providers", AuthCoreModule) as FactoryProvider[]
      ).find((provider) => provider.provide === AUTH_TOKEN);
      assert(factory);
      const backend = factory.useFactory(
        options,
        { em },
        { sendMail: vi.fn() },
        {},
        new UserDeletionService(testRepositories(admin).user, admin),
        createTestAuthContext({ em }?.em, options),
      ) as {
        api: {
          signUpEmail(input: {
            body: {
              email: string;
              name: string;
              password: string;
            };
            returnHeaders: true;
          }): Promise<{
            headers: Headers;
            response: {
              user: {
                id: string;
              };
              token: string;
            };
          }>;
        };
      };
      const registered = await backend.api.signUpEmail({
        body: {
          email: `${randomUUID()}@example.test`,
          name: "Deletion actor",
          password: "old-password",
        },
        returnHeaders: true,
      });
      const signup = registered.response;
      const cookie = registered.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      try {
        const user = await admin.findOneOrFail(User, signup.user.id);
        const session = await admin.findOneOrFail(Session, {
          token: signup.token,
        });
        em.setSessionContext({
          role: "authenticated",
          variables: { "app.auth.user.id": user.id },
        });
        const sessions = new SessionService(
          testRepositories(em).session,
          testRepositories(em).user,
          backend,
          em,
          createTestAuthContext(em, {}),
        );
        const service = new AuthService(
          backend,
          createTestAuthContext(em, withAuthTestFeatures(options)),
          {} as never,
          sessions,
        );
        await RequestContext.run(
          async () => {
            RequestContext.set(REQUEST, { headers: { cookie } });
            stageIdentity({ user, session });
            createTestAuthContext(
              undefined,
              withAuthTestFeatures(options),
            ).refresh();
            await expect(
              service.deleteCurrentUser({ password: "old-password" }),
            ).rejects.toThrow(hookError.message);
            const deleted = phase === "after";
            expect(await admin.count(User, user.id)).toBe(deleted ? 0 : 1);
            expect(await admin.count(Session, { user: user.id })).toBe(
              deleted ? 0 : 1,
            );
            expect(RequestContext.get(User)).toBe(deleted ? undefined : user);
            expect(RequestContext.get(Session)).toBe(
              deleted ? undefined : session,
            );
            if (deleted) {
              expect(() => can("create", Workspace)).toThrow(
                ForbiddenException,
              );
            } else {
              expect(can("create", Workspace)).toBe(true);
            }
            expect(em.getSessionContext()?.role).toBe(
              deleted ? "anonymous" : "authenticated",
            );
            if (deleted) {
              await expect(
                new WorkspaceService(
                  testRepositories(em).workspace,
                  testRepositories(em).workspaceMember,
                  em,
                  options,
                  createTestAuthContext(em, options),
                ).createWorkspace(user, {
                  name: "Denied after deletion",
                  slug: "denied-after-deletion",
                }),
              ).rejects.toThrow(ForbiddenException);
            }
          },
          { type: "http" },
        );
      } finally {
        await admin.nativeDelete(User, signup.user.id);
      }
    },
  );

  it.each([
    "sign-in",
    "social-sign-in",
    "sign-up",
    "impersonate",
    "stop-impersonating",
  ] as const)(
    "rejects %s inside a real transaction without an RLS session",
    async (operation) => {
      await orm.em.fork().transactional(async (em) => {
        expect(em.getSessionContext()).toBeUndefined();
        const authContext = createTestAuthContext(em, withAuthTestFeatures({}));
        const service = new AuthService(
          {},
          authContext,
          {} as never,
          {} as never,
        );
        const adminUsers = createTestAdminUserService(
          em,
          withAuthTestFeatures({}),
          {} as never,
          {} as never,
          authContext,
        );
        const invoke = () =>
          operation === "sign-in"
            ? service.signInEntity({
                email: "user@example.test",
                password: "password",
              })
            : operation === "social-sign-in"
              ? service.signInSocialEntity({ provider: "github" })
              : operation === "sign-up"
                ? service.signUpPayload({
                    email: "user@example.test",
                    name: "User",
                    password: "password",
                  })
                : operation === "impersonate"
                  ? adminUsers.impersonateUserSession(
                      "00000000-0000-4000-8000-000000000123",
                    )
                  : adminUsers.stopImpersonatingSession();
        await expect(invoke()).rejects.toThrow(
          "Change request authentication outside an active transaction",
        );
      });
    },
  );

  it("protects all auth tables with RLS and denies request access to verification tokens", async () => {
    expect(
      await orm.em.execute(
        "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname not in ('mikro_orm_migrations', 'job') and not relrowsecurity",
      ),
    ).toEqual([]);
    const admin = orm.em.fork();
    const verification = admin.create(Verification, {
      identifier: randomUUID(),
      value: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    await admin.persist(verification).flush();
    try {
      for (const role of ["anonymous", "authenticated"]) {
        const em = orm.em.fork({ session: { role } });
        expect(await em.find(Verification, {})).toEqual([]);
      }
      const em = orm.em.fork({ session: { role: "authenticated" } });
      expect(
        await em.nativeUpdate(Verification, verification.id, {
          value: "denied",
        }),
      ).toBe(0);
      expect(await em.nativeDelete(Verification, verification.id)).toBe(0);
      await expect(
        em.insert(Verification, {
          id: randomUUID(),
          identifier: randomUUID(),
          value: "denied",
          expiresAt: new Date(),
        }),
      ).rejects.toThrow(/row.level security/i);
      expect(await admin.count(Verification, verification.id)).toBe(1);
    } finally {
      await admin.nativeDelete(Verification, verification.id);
    }
  });

  it("returns scalar Better Auth userId values without initializing user relations", async () => {
    const admin = orm.em.fork();
    const user = admin.create(User, {
      name: "Adapter owner",
      email: `${randomUUID()}@example.com`,
      emailVerified: true,
    });
    await admin.persist(user).flush();
    const account = admin.create(Account, {
      user,
      issuer: "adapter-test",
      accountId: user.id,
      providerId: "credential",
    });
    const session = admin.create(Session, {
      user,
      token: randomUUID(),
      expiresAt: new Date(Date.now() + 60000),
    });
    await admin.persist([account, session]).flush();
    try {
      const reader = orm.em.fork();
      const adapter = mikroOrmAdapter({
        orm: { em: reader } as MikroORM,
      })({});
      for (const model of ["account", "session"] as const) {
        const entity =
          model === "account"
            ? await reader.findOneOrFail(Account, account.id)
            : await reader.findOneOrFail(Session, session.id);
        expect(entity.user.id).toBe(user.id);
        expect(entity.user.isInitialized()).toBe(false);
        const found = await adapter.findOne({
          model,
          where: [{ field: "userId", value: user.id }],
        });
        expect(found).toMatchObject({ id: entity.id, userId: user.id });
        expect(found).not.toHaveProperty("user");
        expect(entity.user.isInitialized()).toBe(false);
      }
    } finally {
      await admin.nativeDelete(User, user.id);
    }
  });

  it("delegates Session reads to Services while retaining Account ownership RLS", async () => {
    const admin = orm.em.fork();
    const users = ["RLS self", "RLS foreign", "RLS administrator"].map(
      (name, index) =>
        admin.create(User, {
          name,
          email: `${randomUUID()}@example.com`,
          emailVerified: true,
          roles: index === 2 ? ["admin"] : ["user"],
          permissions: [],
        }),
    );
    await admin.persist(users).flush();
    const sessions = users.slice(0, 2).map((user) =>
      admin.create(Session, {
        user,
        token: randomUUID(),
        expiresAt: new Date(Date.now() + 60000),
      }),
    );
    const accounts = users.slice(0, 2).map((user) =>
      admin.create(Account, {
        user,
        issuer: "rls-test",
        providerId: "credential",
        accountId: user.id,
        password: "not-a-real-password",
      }),
    );
    await admin.persist([...sessions, ...accounts]).flush();
    const scoped = (id: string, role = "authenticated") => {
      const em = orm.em.fork();
      em.setSessionContext({
        role,
        variables: {
          "app.auth.user.id": id,
          "app.auth.workspace.id": "",
        },
      });
      return em;
    };
    try {
      const sessionIds = sessions.map((s) => s.id);
      const accountIds = accounts.map((a) => a.id);
      expect(
        (
          await scoped(users[0].id).find(
            Session,
            { id: sessionIds },
            { exclude: ["token"] },
          )
        ).map((s) => s.id),
      ).toEqual(expect.arrayContaining(sessionIds));
      expect(
        await scoped("", "anonymous").find(
          Session,
          { id: sessionIds },
          { exclude: ["token"] },
        ),
      ).toEqual([]);
      expect(await scoped(users[2].id).count(Session, { id: sessionIds })).toBe(
        2,
      );
      expect(
        (
          await scoped(users[0].id).find(
            Account,
            { id: accountIds },
            { exclude: ["password", "accessToken", "refreshToken", "idToken"] },
          )
        ).map((a) => a.id),
      ).toEqual([accounts[0].id]);
      expect(await scoped(users[2].id).count(Account, { id: accountIds })).toBe(
        0,
      );
      expect(
        await scoped(users[0].id).findOne(Session, sessions[0].id),
      ).toMatchObject({ token: sessions[0].token });
      expect(
        await scoped(users[0].id).findOne(Account, accounts[0].id),
      ).toMatchObject({ password: accounts[0].password });
      expect(
        await scoped(users[0].id).nativeDelete(Session, sessions[0].id),
      ).toBe(0);
      expect(await scoped("", "anonymous").count(Session, {})).toBe(0);
      // Removing a child through the ORM must never cascade upward to its user.
      await admin.remove(sessions[0]).flush();
      await admin.remove(accounts[0]).flush();
      expect(await admin.count(User, users[0].id)).toBe(1);
    } finally {
      await admin.nativeDelete(Account, { id: accounts.map((a) => a.id) });
      await admin.nativeDelete(Session, { id: sessions.map((s) => s.id) });
      await admin.nativeDelete(User, { id: users.map((u) => u.id) });
    }
  });
});
