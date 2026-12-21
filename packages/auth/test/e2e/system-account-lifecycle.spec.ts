import { randomUUID } from "node:crypto";

import { EntityManager, type EventArgs } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

import { SystemAccountService } from "../../src/admin/services/system-account.service.js";
import { SystemApiKey } from "../../src/api-key/dtos/system-api-key.object.js";
import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { SystemApiKeyEntity } from "../../src/api-key/entities/system-api-key.entity.js";
import { UserApiKeyEntity } from "../../src/api-key/entities/user-api-key.entity.js";
import { WorkspaceApiKeyEntity } from "../../src/api-key/entities/workspace-api-key.entity.js";
import { ApiKeyAuthenticationService } from "../../src/api-key/services/api-key-authentication.service.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import { getCurrentApiKey } from "../../src/api-key/utils/get-current-api-key.util.js";
import { hashApiKey } from "../../src/api-key/utils/hash-api-key.util.js";
import { resolveRequestPermissions } from "../../src/common/utils/resolve-request-permissions.util.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../../src/workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../src/workspace/entities/workspace-member.entity.js";
import { WorkspaceService } from "../../src/workspace/services/workspace.service.js";
import {
  createTestApiKeyService,
  createTestAuthContext,
} from "../fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../fixtures/enabled-auth-features.fixture.js";
import { testRepositories } from "../fixtures/repositories.fixture.js";
import {
  createSystemAccountTestHarness,
  SYSTEM_ACCOUNT_TEST_OPTIONS as options,
  type SystemAccountTestHarness,
} from "../fixtures/system-account.fixture.js";

describe("system account and API-key lifecycle", () => {
  let harness: SystemAccountTestHarness;

  beforeAll(async () => {
    harness = await createSystemAccountTestHarness();
  });
  afterAll(async () => {
    await harness?.orm.close();
  });

  it("recomputes grants after reducing the account ceiling and rejects disabled accounts and keys", async () => {
    const { orm, otherWorkspace, asAdministrator, issue, withKey } = harness;
    const issued = await issue();
    await asAdministrator((accounts) =>
      accounts.updateSystemAccount(issued.account.id, {
        permissions: ["user:read"],
      }),
    );
    await withKey(issued.apiKey, async (em) => {
      expect(
        resolveRequestPermissions(withAuthTestFeatures(options)).user,
      ).toEqual(["user:read"]);
      await expect(
        new WorkspaceService(
          testRepositories(em).workspace,
          testRepositories(em).workspaceMember,
          em,
          options,
          createTestAuthContext(em, options),
        ).getPlatformWorkspace(otherWorkspace.id),
      ).rejects.toThrow(/not allowed/i);
    });
    await asAdministrator((accounts) =>
      accounts.updateSystemAccount(issued.account.id, { enabled: false }),
    );
    await expect(withKey(issued.apiKey, () => null)).rejects.toThrow(
      /Invalid API key/,
    );
    await asAdministrator((accounts) =>
      accounts.updateSystemAccount(issued.account.id, { enabled: true }),
    );
    await asAdministrator((_accounts, keys) =>
      keys.revokeSystemApiKey(issued.entity.id),
    );
    await expect(withKey(issued.apiKey, () => null)).rejects.toThrow(/revoked/);
    const firstRevocation = (
      await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id)
    ).revokedAt;
    await asAdministrator((_accounts, keys) =>
      keys.revokeSystemApiKey(issued.entity.id),
    );
    expect(
      (await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id)).revokedAt,
    ).toEqual(firstRevocation);
  });

  it("retains system keys when the creator is deleted and cascades deletion when the system account is deleted", async () => {
    const { orm, asAdministrator, withKey } = harness;
    const em = orm.em.fork();
    const creator = em.create(User, {
      name: "Creator",
      email: randomUUID() + "@example.test",
      emailVerified: true,
      roles: ["admin"],
    });
    await em.persist(creator).flush();
    const issued = await asAdministrator(async (accounts, keys) => {
      const account = await accounts.createSystemAccount({
        name: "Independent",
        permissions: ["user:read"],
      });
      return {
        account,
        ...(await keys.createSystemApiKey({
          systemAccountId: account.id,
          name: "Independent",
          permissions: ["user:read"],
        })),
      };
    }, creator);
    await em.nativeDelete(User, creator.id);
    expect(
      await em.findOne(SystemAccount, issued.account.id, { refresh: true }),
    ).toMatchObject({ createdBy: null });
    await withKey(issued.apiKey, () => {
      expect(getCurrentApiKey()?.systemAccount?.id).toBe(issued.account.id);
      expect(getCurrentApiKey()?.createdBy).toBeNull();
    });
    await asAdministrator((accounts) =>
      accounts.deleteSystemAccount(issued.account.id),
    );
    expect(await em.count(ApiKey, issued.entity.id)).toBe(0);
    await expect(withKey(issued.apiKey, () => null)).rejects.toThrow(
      /Invalid API key/,
    );
  });

  it("checks the resulting account grant ceiling when a limited administrator re-enables credentials", async () => {
    const { orm, administrator, asAdministrator, issue, withKey } = harness;
    const issued = await issue();
    await asAdministrator((accounts) =>
      accounts.updateSystemAccount(issued.account.id, { enabled: false }),
    );
    const configuration: AuthModuleOptions = {
      ...options,
      features: {
        ...options.features,
        user: {
          adminRoles: ["operator"],
          roles: { operator: ["system-account:write", "user:read"] },
        },
      },
    };
    const operator = Object.assign(new User(), administrator, {
      roles: ["operator"],
    });
    await asAdministrator(async (_accounts, _keys, em) => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const accounts = new SystemAccountService(
        testRepositories(em).systemAccount,
        em,
        withAuthTestFeatures(configuration),
      );
      await expect(
        accounts.updateSystemAccount(issued.account.id, { enabled: true }),
      ).rejects.toThrow(/exceed issuer permissions/i);
      expect(
        (
          await orm.em
            .fork({ disableContextResolution: true })
            .findOneOrFail(SystemAccount, issued.account.id)
        ).enabled,
      ).toBe(false);
      const narrowed = await accounts.updateSystemAccount(issued.account.id, {
        enabled: true,
        permissions: ["user:read"],
      });
      expect(narrowed.enabled).toBe(true);
      expect(narrowed.permissions).toEqual(["user:read"]);
      await accounts.updateSystemAccount(issued.account.id, { enabled: false });
    }, operator);
    // Revocation stays available even if the administrator cannot re-grant the account's permissions.
    await asAdministrator((accounts) =>
      accounts.updateSystemAccount(issued.account.id, {
        enabled: true,
        permissions: ["user:read", "workspace:read-any"],
      }),
    );
    await asAdministrator(async (_accounts, _keys, em) => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const accounts = new SystemAccountService(
        testRepositories(em).systemAccount,
        em,
        withAuthTestFeatures(configuration),
      );
      expect(
        (
          await accounts.updateSystemAccount(issued.account.id, {
            enabled: false,
          })
        ).enabled,
      ).toBe(false);
      await expect(
        accounts.updateSystemAccount(issued.account.id, { enabled: true }),
      ).rejects.toThrow(/exceed issuer permissions/i);
    }, operator);
    await expect(withKey(issued.apiKey, () => null)).rejects.toThrow(
      /Invalid API key/,
    );
  });

  it("reloads key grants after locking the account before extending expiration", async () => {
    const { orm, administrator, asAdministrator, issue } = harness;
    const issued = await issue();
    await asAdministrator((_accounts, keys) =>
      keys.updateSystemApiKey(issued.entity.id, {
        permissions: ["user:read"],
      }),
    );
    const configuration: AuthModuleOptions = {
      ...options,
      features: {
        ...options.features,
        user: {
          adminRoles: ["operator"],
          roles: { operator: ["system-account-api-key:write", "user:read"] },
        },
      },
    };
    const operator = Object.assign(new User(), administrator, {
      roles: ["operator"],
    });
    let changed = false;
    orm.em.getEventManager().registerSubscriber({
      getSubscribedEntities: () => [SystemAccount],
      async onLoad({ entity, em }: EventArgs<SystemAccount>) {
        if (!changed && entity.id === issued.account.id) {
          changed = true;
          // Reproduce a stored key changing after hydration, before the account lock.
          // This uses a database write so a stale managed instance cannot satisfy the check.
          await em.nativeUpdate(ApiKey, issued.entity.id, {
            permissions: ["workspace:read-any"],
          });
        }
      },
    });
    await asAdministrator(async (_accounts, _keys, em) => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const keys = new SystemApiKeyService(
        testRepositories(em).apiKey,
        testRepositories(em).systemAccount,
        em,
        withAuthTestFeatures(configuration),
        createTestApiKeyService(em, withAuthTestFeatures(configuration)),
        new SystemAccountService(
          testRepositories(em).systemAccount,
          em,
          withAuthTestFeatures(configuration),
        ),
      );
      await expect(
        keys.updateSystemApiKey(issued.entity.id, {
          expiresAt: new Date(Date.now() + 60000),
        }),
      ).rejects.toThrow(/exceed issuer permissions/i);
    }, operator);
    expect(changed).toBe(true);
    expect(
      (await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id)).revokedAt,
    ).toBeNull();
  });

  it.each(
    ["user", "member", "workspace", "system_account"].flatMap((kind) => [
      { kind, removal: "SQL" },
      { kind, removal: "ORM" },
    ]),
  )(
    "cascades $kind-key deletion after $removal owner deletion with a warm identity map",
    async ({ kind, removal }) => {
      const em = harness.orm.em.fork();
      const tenant = em.create(Workspace, {
        name: "Cascade tenant",
        slug: `cascade-${kind.replaceAll("_", "-")}-${removal.toLowerCase()}`,
      });
      const owner =
        kind === "user"
          ? em.create(User, {
              name: "Cascade user",
              email: randomUUID() + "@example.test",
              emailVerified: true,
            })
          : kind === "system_account"
            ? em.create(SystemAccount, {
                name: "Cascade system",
                permissions: ["user:read"],
              })
            : em.create(WorkspaceMember, {
                workspace: tenant,
                name: "Cascade member",
                user: null,
              });
      const plaintext = randomUUID();
      const data = { name: "Cascaded key", key: hashApiKey(plaintext) };
      const credential =
        owner instanceof User
          ? em.create(UserApiKeyEntity, { ...data, user: owner })
          : owner instanceof SystemAccount
            ? em.create(SystemApiKeyEntity, { ...data, systemAccount: owner })
            : em.create(WorkspaceApiKeyEntity, { ...data, member: owner });
      await em.persist(credential).flush();
      const auth = new ApiKeyAuthenticationService(
        testRepositories(em).apiKey,
        testRepositories(em).systemAccount,
        testRepositories(em).user,
        testRepositories(em).workspaceMember,
        em,
        withAuthTestFeatures(options),
      );
      await expect(auth.validate(plaintext)).resolves.toMatchObject({
        apiKey: { id: credential.id },
      });
      if (removal === "ORM") {
        await em.remove(kind === "workspace" ? tenant : owner).flush();
      } else if (kind === "user") {
        await em.nativeDelete(User, owner.id);
      } else if (kind === "system_account") {
        await em.nativeDelete(SystemAccount, owner.id);
      } else if (kind === "workspace") {
        await em.nativeDelete(Workspace, tenant.id);
      } else {
        await em.nativeDelete(WorkspaceMember, owner.id);
      }
      await expect(auth.validate(plaintext)).rejects.toThrow("Invalid API key");
      expect(await harness.orm.em.fork().count(ApiKey, credential.id)).toBe(0);
    },
  );

  it("preserves a newer usage timestamp when an earlier request flushes", async () => {
    const { orm, administrator, withKey } = harness;
    const observer = orm.em.fork();
    const plaintext = randomUUID();
    const key = observer.create(UserApiKeyEntity, {
      key: hashApiKey(plaintext),
      user: administrator,
      name: "Usage tracking",
    });
    await observer.flush();

    await withKey(plaintext, async (requestEm) => {
      await observer.refresh(key);
      expect(key.lastUsedAt).toBeInstanceOf(Date);
      const later = new Date(Date.now() + 1000);
      await observer.nativeUpdate(ApiKey, key.id, { lastUsedAt: later });

      await requestEm.flush();

      await observer.refresh(key);
      expect(key.lastUsedAt).toEqual(later);
    });
  });

  it("preserves the first revocation during concurrent requests and refreshes warmed authentication state", async () => {
    const { orm, administrator, asAdministrator, issue } = harness;
    const issued = await issue(["user:read"]);
    const auth = new ApiKeyAuthenticationService(
      testRepositories(orm.em.fork()).apiKey,
      testRepositories(orm.em.fork()).systemAccount,
      testRepositories(orm.em.fork()).user,
      testRepositories(orm.em.fork()).workspaceMember,
      orm.em.fork(),
      withAuthTestFeatures(options),
    );
    await expect(auth.validate(issued.apiKey)).resolves.toMatchObject({
      apiKey: { id: issued.entity.id },
    });
    const original = await orm.em
      .fork()
      .findOneOrFail(ApiKey, issued.entity.id);
    const first = orm.em.fork();
    const second = orm.em.fork();
    const snapshots = await Promise.all([
      first.findOneOrFail(ApiKey, issued.entity.id),
      second.findOneOrFail(ApiKey, issued.entity.id),
    ]);
    const results = await asAdministrator(
      async () =>
        await Promise.all(
          [first, second].map((em, index) =>
            RequestContext.run(() => {
              RequestContext.set(EntityManager, em);
              return createTestApiKeyService(
                em,
                withAuthTestFeatures(options),
              ).revoke(snapshots[index]);
            }),
          ),
        ),
    );
    expect(results[0].revokedAt).toBeInstanceOf(Date);
    expect(results[1].revokedAt).toEqual(results[0].revokedAt);
    await expect(auth.validate(issued.apiKey)).rejects.toThrow(
      "API key is revoked",
    );
    await asAdministrator(async (_accounts, keys) => {
      await expect(
        keys.updateSystemApiKey(issued.entity.id, {
          name: "Revoked key",
          expiresAt: null,
        }),
      ).rejects.toThrow("API key is revoked");
    });
    const updated = await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id);
    expect(updated).toMatchObject({
      name: original.name,
      key: original.key,
      permissions: original.permissions,
      lastUsedAt: original.lastUsedAt,
      revokedAt: results[0].revokedAt,
    });
    expect(updated.revokedBy?.id).toBe(administrator.id);
    expect(updated.systemAccount?.id).toBe(issued.account.id);
    await asAdministrator((accounts) =>
      accounts.deleteSystemAccount(issued.account.id),
    );
    expect(await orm.em.fork().count(ApiKey, issued.entity.id)).toBe(0);
  });

  it("removes system keys on direct deletion of their system account", async () => {
    const { orm, asAdministrator, issue, withKey } = harness;
    const issued = await issue(["user:read"]);
    await orm.em.fork().nativeDelete(SystemAccount, issued.account.id);
    expect(await orm.em.fork().count(ApiKey, issued.entity.id)).toBe(0);
    await asAdministrator(async (_accounts, keys) => {
      await expect(keys.revokeSystemApiKey(issued.entity.id)).rejects.toThrow(
        "System account API key not found",
      );
    });
    await expect(withKey(issued.apiKey, () => null)).rejects.toThrow(
      "Invalid API key",
    );
  });

  it("rejects revocation when the record was deleted after it was read", async () => {
    const { orm, asAdministrator, issue } = harness;
    const issued = await issue(["user:read"]);
    const em = orm.em.fork();
    const snapshot = await em.findOneOrFail(ApiKey, issued.entity.id);
    await orm.em.fork().nativeDelete(ApiKey, issued.entity.id);
    await asAdministrator(async () => {
      await expect(
        createTestApiKeyService(em, withAuthTestFeatures(options)).revoke(
          snapshot,
        ),
      ).rejects.toThrow("API key not found");
    });
    expect(snapshot.revokedAt).toBeNull();
    expect(await orm.em.fork().count(ApiKey, issued.entity.id)).toBe(0);
  });

  it("enforces revocation field restrictions before writing an audit timestamp", async () => {
    const { orm, asAdministrator, issue, withKey } = harness;
    const issued = await issue(["user:read"]);
    const configuration: AuthModuleOptions = {
      ...options,
      buildAbility: ({ builder: { cannot } }) => {
        cannot("write", SystemApiKey, ["revokedAt"]);
      },
    };
    await asAdministrator(async (_accounts, _keys, em) => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const keys = new SystemApiKeyService(
        testRepositories(em).apiKey,
        testRepositories(em).systemAccount,
        em,
        withAuthTestFeatures(configuration),
        createTestApiKeyService(em, withAuthTestFeatures(configuration)),
        new SystemAccountService(
          testRepositories(em).systemAccount,
          em,
          withAuthTestFeatures(configuration),
        ),
      );
      await expect(keys.revokeSystemApiKey(issued.entity.id)).rejects.toThrow(
        /not allowed/i,
      );
      await expect(
        keys.updateSystemApiKey(issued.entity.id, {
          name: "Allowed audit edit",
        }),
      ).resolves.toMatchObject({ name: "Allowed audit edit" });
    });
    expect(
      (await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id)).revokedAt,
    ).toBeNull();
    await expect(withKey(issued.apiKey, () => null)).resolves.toBeNull();
  });

  it("rolls back account deletion and cascaded key deletion together with the surrounding transaction", async () => {
    const { orm, asAdministrator, issue, withKey } = harness;
    const issued = await issue(["user:read"]);
    await asAdministrator(async () => {
      const em = orm.em.fork({ disableContextResolution: true });
      RequestContext.set(EntityManager, em);
      await expect(
        em.transactional(async (tx) => {
          await new SystemAccountService(
            testRepositories(tx).systemAccount,
            tx,
            withAuthTestFeatures(options),
          ).deleteSystemAccount(issued.account.id);
          expect(await tx.count(ApiKey, issued.entity.id)).toBe(0);
          throw new Error("Abort surrounding operation");
        }),
      ).rejects.toThrow("Abort surrounding operation");
    });
    const em = orm.em.fork();
    expect(await em.findOne(SystemAccount, issued.account.id)).not.toBeNull();
    expect(
      (await em.findOneOrFail(ApiKey, issued.entity.id)).revokedAt,
    ).toBeNull();
    await expect(withKey(issued.apiKey, () => null)).resolves.toBeNull();
  });

  it("cascades only keys matching the deleted system account discriminator even when UUIDs collide across owner types", async () => {
    const { orm, asAdministrator, issue, withKey } = harness;
    const issued = await issue(["user:read"]);
    const unrelated = await issue(["user:read"]);
    const seed = orm.em.fork();
    const collidingUser = seed.create(User, {
      id: issued.account.id,
      name: "Colliding UUID user",
      email: randomUUID() + "@example.test",
      emailVerified: true,
    });
    const sibling = seed.create(SystemApiKeyEntity, {
      name: "Sibling credential",
      key: hashApiKey(randomUUID()),
      systemAccount: issued.account,
      permissions: ["user:read"],
    });
    const otherScope = seed.create(UserApiKeyEntity, {
      name: "Other owner type",
      key: hashApiKey(randomUUID()),
      user: collidingUser,
      permissions: [],
    });
    await seed.persist([collidingUser, sibling, otherScope]).flush();
    await asAdministrator((accounts) =>
      accounts.deleteSystemAccount(issued.account.id),
    );
    const read = orm.em.fork();
    expect(await read.findOne(SystemAccount, issued.account.id)).toBeNull();
    expect(await read.count(ApiKey, issued.entity.id)).toBe(0);
    expect(await read.count(ApiKey, sibling.id)).toBe(0);
    for (const id of [unrelated.entity.id, otherScope.id]) {
      expect((await read.findOneOrFail(ApiKey, id)).revokedAt).toBeNull();
    }
    await expect(withKey(issued.apiKey, () => null)).rejects.toThrow(
      "Invalid API key",
    );
    await asAdministrator(async (_accounts, keys) => {
      await expect(
        keys.updateSystemApiKey(issued.entity.id, {
          name: "Deleted deployment",
        }),
      ).rejects.toThrow("System account API key not found");
      await expect(keys.revokeSystemApiKey(issued.entity.id)).rejects.toThrow(
        "System account API key not found",
      );
    });
  });

  it("enforces field restrictions when renaming a system key while still allowing revocation", async () => {
    const { orm, asAdministrator, issue } = harness;
    const issued = await issue(["user:read"]);
    const configuration: AuthModuleOptions = {
      ...options,
      buildAbility: ({ builder: { cannot } }) => {
        cannot("write", SystemApiKey, ["name"]);
      },
    };
    await asAdministrator(async (_accounts, _keys, em) => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const keys = new SystemApiKeyService(
        testRepositories(em).apiKey,
        testRepositories(em).systemAccount,
        em,
        withAuthTestFeatures(configuration),
        createTestApiKeyService(em, withAuthTestFeatures(configuration)),
        new SystemAccountService(
          testRepositories(em).systemAccount,
          em,
          withAuthTestFeatures(configuration),
        ),
      );
      await expect(
        keys.updateSystemApiKey(issued.entity.id, { name: "Forbidden rename" }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        keys.revokeSystemApiKey(issued.entity.id),
      ).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    });
    expect(
      (await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id)).name,
    ).toBe("Integration");
  });
});
