import { randomUUID } from "node:crypto";

import { EntityManager } from "@mikro-orm/pglite";
import { RequestContext } from "@nest-boot/request-context";

import { SystemAccountService } from "../../src/admin/services/system-account.service.js";
import { SystemApiKey } from "../../src/api-key/dtos/system-api-key.object.js";
import { ApiKey } from "../../src/api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../src/api-key/entities/system-account.entity.js";
import { ApiKeyAuthenticationService } from "../../src/api-key/services/api-key-authentication.service.js";
import { SystemApiKeyService } from "../../src/api-key/services/system-api-key.service.js";
import { getCurrentApiKey } from "../../src/api-key/utils/get-current-api-key.util.js";
import { hashApiKey } from "../../src/api-key/utils/hash-api-key.util.js";
import { getAuthAbility } from "../../src/common/utils/get-auth-ability.util.js";
import { resolveRequestPermissions } from "../../src/common/utils/resolve-request-permissions.util.js";
import { SELECTED_WORKSPACE } from "../../src/core/constants/auth.constants.js";
import { Session } from "../../src/core/entities/session.entity.js";
import { User } from "../../src/core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../src/core/interfaces/auth-module-options.interface.js";
import { UserService } from "../../src/core/services/user.service.js";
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

describe("independent system accounts with real persistence and authentication", () => {
  let harness: SystemAccountTestHarness;

  beforeAll(async () => {
    harness = await createSystemAccountTestHarness();
  });
  afterAll(async () => {
    await harness?.orm.close();
  });

  it("stores all three owner kinds in one table and rejects duplicate credentials across kinds", async () => {
    const { orm, administrator, workspace, issue } = harness;
    const { account, entity, apiKey } = await issue();
    const em = orm.em.fork();
    const member = em.create(WorkspaceMember, {
      workspace,
      user: null,
      name: "WorkspaceMember key owner",
    });
    const userKey = em.create(ApiKey, {
      name: "User",
      owner: administrator,
      key: randomUUID(),
    });
    const memberKey = em.create(ApiKey, {
      name: "WorkspaceMember",
      owner: member,
      key: randomUUID(),
    });
    await em.persist([userKey, memberKey]).flush();
    const rows = await em.execute<{ owner_type: string; owner_id: string }[]>(
      "select owner_type, owner_id::text as owner_id from api_key where id in (?, ?, ?) order by owner_type",
      [entity.id, userKey.id, memberKey.id],
    );
    expect(rows).toEqual([
      { owner_type: "system_account", owner_id: account.id },
      { owner_type: "user", owner_id: administrator.id },
      { owner_type: "workspace_member", owner_id: member.id },
    ]);
    await expect(
      em.execute(
        "insert into api_key (id, name, key, owner_type, owner_id) values (gen_random_uuid(), 'Duplicate', ?, 'user', ?)",
        [hashApiKey(apiKey), administrator.id],
      ),
    ).rejects.toThrow(/unique/i);
    expect(
      await em.execute(
        "select to_regclass('user_api_key') as user_key, to_regclass('member_api_key') as member_key, to_regclass('system_account_api_key') as system_key",
      ),
    ).toEqual([{ user_key: null, member_key: null, system_key: null }]);
  });

  it("selects a workspace without a user or member and retains platform grant boundaries", async () => {
    const {
      administrator,
      ordinary,
      workspace,
      otherWorkspace,
      issue,
      withKey,
    } = harness;
    const issued = await issue();
    await withKey(issued.apiKey, async (em) => {
      expect(RequestContext.get(User)).toBeUndefined();
      expect(RequestContext.get(WorkspaceMember)).toBeUndefined();
      expect(RequestContext.get<Workspace | null>(SELECTED_WORKSPACE)?.id).toBe(
        otherWorkspace.id,
      );
      expect(em.getSessionContext()?.variables).toMatchObject({
        "app.auth.user.id": "",
        "app.auth.workspace_member.id": "",
        "app.auth.workspace.id": otherWorkspace.id,
      });
      const service = new WorkspaceService(
        testRepositories(em).workspace,
        testRepositories(em).workspaceMember,
        em,
        options,
        createTestAuthContext(em, options),
      );
      const page = await service.getPlatformWorkspaceConnection({ first: 100 });
      expect(page.edges.map(({ node }) => node.id)).toEqual(
        expect.arrayContaining([workspace.id, otherWorkspace.id]),
      );
      expect(
        await service.getPlatformWorkspace(otherWorkspace.id),
      ).toMatchObject({ id: otherWorkspace.id });
      const users = await new UserService(
        testRepositories(em).user,
        em,
        withAuthTestFeatures(options),
      ).getUserConnection({ first: 100 });
      expect(users.edges.map(({ node }) => node.id)).toEqual(
        expect.arrayContaining([administrator.id, ordinary.id]),
      );
      const ability = getAuthAbility();
      expect(ability.can("read", User)).toBe(true);
      expect(ability.can("update", User)).toBe(false);
      await expect(
        service.updatePlatformWorkspace(workspace.id, { name: "Denied" }),
      ).rejects.toThrow(/not allowed/i);
      expect(
        resolveRequestPermissions(withAuthTestFeatures(options)).workspace,
      ).toEqual([]);
    });
  });

  it.each(["ordinary", "system"])(
    "denies %s credentials access to system-account and key management",
    async (kind) => {
      const { ordinary, asAdministrator, issue, withKey } = harness;
      const attempt = async (em: EntityManager) => {
        const accounts = new SystemAccountService(
          testRepositories(em).systemAccount,
          em,
          withAuthTestFeatures(options),
        );
        const keys = new SystemApiKeyService(
          testRepositories(em).apiKey,
          testRepositories(em).systemAccount,
          em,
          withAuthTestFeatures(options),
          createTestApiKeyService(em, withAuthTestFeatures(options)),
          new SystemAccountService(
            testRepositories(em).systemAccount,
            em,
            withAuthTestFeatures(options),
          ),
        );
        await expect(
          accounts.createSystemAccount({
            name: "Escalation",
            permissions: ["user:read"],
          }),
        ).rejects.toThrow(/administrator session/i);
        await expect(
          accounts.getSystemAccountConnection({ first: 1 }),
        ).rejects.toThrow(/administrator session/i);
        await expect(
          keys.createSystemApiKey({
            systemAccountId: "00000000-0000-4000-8000-000000000001",
            name: "Escalation",
            permissions: ["user:read"],
          }),
        ).rejects.toThrow(/administrator session/i);
      };
      if (kind === "ordinary") {
        await asAdministrator(async (_accounts, _keys, em) => {
          await attempt(em);
        }, ordinary);
      } else {
        await withKey((await issue()).apiKey, attempt);
      }
    },
  );

  it("requires explicit system-key grants; an empty list never inherits account privileges", async () => {
    const { asAdministrator, issue, withKey } = harness;
    const { account } = await issue();
    const created = await asAdministrator((_accounts, keys) =>
      keys.createSystemApiKey({
        systemAccountId: account.id,
        name: "No grants",
      }),
    );
    await withKey(created.apiKey, async (em) => {
      expect(
        resolveRequestPermissions(withAuthTestFeatures(options)).user,
      ).toEqual([]);
      await expect(
        new WorkspaceService(
          testRepositories(em).workspace,
          testRepositories(em).workspaceMember,
          em,
          options,
          createTestAuthContext(em, options),
        ).getPlatformWorkspaceConnection({
          first: 1,
        }),
      ).rejects.toThrow(/not allowed/i);
    });
  });

  it("enforces issuer, account and configuration ceilings when issuing or changing system keys", async () => {
    await harness.asAdministrator(async (accounts, keys) => {
      const account = await accounts.createSystemAccount({
        name: "Limited",
        permissions: ["user:read"],
      });
      await expect(
        keys.createSystemApiKey({
          systemAccountId: account.id,
          name: "Too broad",
          permissions: ["workspace:read-any"],
        }),
      ).rejects.toThrow(/exceed system account/i);
      await expect(
        keys.createSystemApiKey({
          systemAccountId: account.id,
          name: "Config",
          permissions: ["user:delete"],
        }),
      ).rejects.toThrow(/configured allowedPermissions/i);
      const created = await keys.createSystemApiKey({
        systemAccountId: account.id,
        name: "Valid",
        permissions: ["user:read"],
      });
      await expect(
        keys.updateSystemApiKey(created.entity.id, {
          permissions: ["workspace:read-any"],
        }),
      ).rejects.toThrow(/exceed system account/i);
      expect(
        (await keys.getSystemApiKey(created.entity.id))?.permissions,
      ).toEqual(["user:read"]);
      expect(await keys.getSystemApiKey(created.entity.id)).not.toHaveProperty(
        "key",
      );
    });
  });

  it("applies platform write grants independently of membership and keeps the system identity after tenant deletion", async () => {
    const { orm, issue, withKey } = harness;
    const { apiKey } = await issue([
      "workspace:read-any",
      "workspace:update-any",
      "workspace:delete-any",
    ]);
    const admin = orm.em.fork();
    const tenant = admin.create(Workspace, {
      name: "Platform-managed tenant",
      slug: "platform-managed-tenant",
    });
    const member = admin.create(WorkspaceMember, {
      workspace: tenant,
      user: null,
      name: "Tenant automation",
    });
    const memberKey = admin.create(ApiKey, {
      owner: member,
      key: randomUUID(),
      name: "Tenant key",
    });
    await admin.persist(memberKey).flush();
    await withKey(apiKey, async (em) => {
      const service = new WorkspaceService(
        testRepositories(em).workspace,
        testRepositories(em).workspaceMember,
        em,
        options,
        createTestAuthContext(em, options),
      );
      expect(
        (
          await service.updatePlatformWorkspace(tenant.id, {
            name: "Renamed tenant",
          })
        ).name,
      ).toBe("Renamed tenant");
      expect((await service.deletePlatformWorkspace(tenant.id)).id).toBe(
        tenant.id,
      );
      expect(getCurrentApiKey()?.ownerType).toBe("system_account");
      expect(await service.getPlatformWorkspace(tenant.id)).toBeNull();
      await expect(
        service.updatePlatformWorkspace(tenant.id, { name: "Missing" }),
      ).rejects.toThrow(/not found/i);
      await expect(service.deletePlatformWorkspace(tenant.id)).rejects.toThrow(
        /not found/i,
      );
    });
    expect(await admin.count(ApiKey, memberKey.id)).toBe(0);
  });

  it("rejects missing accounts and keys and cannot delegate grants beyond a limited administrator", async () => {
    const { administrator, asAdministrator } = harness;
    await asAdministrator(async (accounts, keys) => {
      expect(
        await accounts.getSystemAccount("00000000-0000-4000-8000-999999999999"),
      ).toBeNull();
      expect(
        await keys.getSystemApiKey("00000000-0000-4000-8000-999999999999"),
      ).toBeNull();
      await expect(
        accounts.updateSystemAccount("00000000-0000-4000-8000-999999999999", {
          name: "Missing",
        }),
      ).rejects.toThrow(/not found/i);
      await expect(
        accounts.deleteSystemAccount("00000000-0000-4000-8000-999999999999"),
      ).rejects.toThrow(/not found/i);
      await expect(
        keys.createSystemApiKey({
          systemAccountId: "00000000-0000-4000-8000-999999999999",
          name: "Missing",
        }),
      ).rejects.toThrow(/not found/i);
      await expect(
        keys.updateSystemApiKey("00000000-0000-4000-8000-999999999999", {
          name: "Missing",
        }),
      ).rejects.toThrow(/not found/i);
      await expect(
        keys.revokeSystemApiKey("00000000-0000-4000-8000-999999999999"),
      ).rejects.toThrow(/not found/i);
    });
    const configuration: AuthModuleOptions = {
      ...options,
      user: {
        adminRoles: ["operator"],
        roles: {
          operator: [
            "system-account:write",
            "system-account-api-key:write",
            "user:read",
          ],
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
        accounts.createSystemAccount({
          name: "Excessive",
          permissions: ["workspace:read-any"],
        }),
      ).rejects.toThrow(/exceed issuer permissions/i);
      const account = await accounts.createSystemAccount({
        name: "Limited issuer",
        permissions: ["user:read"],
      });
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
        keys.createSystemApiKey({
          systemAccountId: account.id,
          name: "Excessive",
          permissions: ["workspace:read-any"],
        }),
      ).rejects.toThrow(/exceed issuer permissions/i);
    }, operator);
  });

  it("honors conditional account and proposed-key restrictions before persisting changes", async () => {
    const { orm, asAdministrator, issue } = harness;
    const issued = await issue();
    const configuration: AuthModuleOptions = {
      ...options,
      buildAbility: ({ builder: { cannot } }) => {
        cannot("write", SystemAccount, { name: "Blocked" });
        cannot("write", SystemApiKey, { name: "Blocked" });
      },
    };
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
        accounts.createSystemAccount({ name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        accounts.updateSystemAccount(issued.account.id, { name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        keys.createSystemApiKey({
          systemAccountId: issued.account.id,
          name: "Blocked",
        }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        keys.updateSystemApiKey(issued.entity.id, { name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
    });
    expect(
      (await orm.em.fork().findOneOrFail(SystemAccount, issued.account.id))
        .name,
    ).toBe(issued.account.name);
    expect(
      (await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id)).name,
    ).toBe("Integration");
  });

  it("keeps denied changes out of an unscoped caller's later flush", async () => {
    const { orm, asAdministrator, issue } = harness;
    const issued = await issue();
    const configuration: AuthModuleOptions = {
      ...options,
      buildAbility: ({ builder: { cannot } }) => {
        cannot("write", SystemAccount, { name: "Blocked" });
        cannot("write", SystemApiKey, { name: "Blocked" });
      },
    };
    await asAdministrator(async () => {
      // Exercise runAuthQuery's unscoped fast path and a subsequent unrelated flush.
      const em = orm.em.fork({ useContext: false });
      RequestContext.set(EntityManager, em);
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      const accounts = new SystemAccountService(
        testRepositories(em).systemAccount,
        em,
        withAuthTestFeatures(configuration),
      );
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
        accounts.createSystemAccount({ name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        accounts.updateSystemAccount(issued.account.id, { name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        keys.createSystemApiKey({
          systemAccountId: issued.account.id,
          name: "Blocked",
        }),
      ).rejects.toThrow(/not allowed/i);
      await expect(
        keys.updateSystemApiKey(issued.entity.id, { name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
      await em.flush();
    });
    const em = orm.em.fork();
    expect(await em.count(SystemAccount, { name: "Blocked" })).toBe(0);
    expect(await em.count(ApiKey, { name: "Blocked" })).toBe(0);
    expect(
      (await em.findOneOrFail(SystemAccount, issued.account.id)).name,
    ).toBe(issued.account.name);
    expect((await em.findOneOrFail(ApiKey, issued.entity.id)).name).toBe(
      "Integration",
    );
  });

  it("requires a human session even when a user API key belongs to an administrator", async () => {
    const { orm, administrator, withKey } = harness;
    const em = orm.em.fork();
    const plaintext = randomUUID();
    const key = em.create(ApiKey, {
      name: "Administrator API key",
      owner: administrator,
      key: hashApiKey(plaintext),
    });
    await em.persist(key).flush();
    await withKey(plaintext, async (scoped) => {
      expect(RequestContext.get(User)?.id).toBe(administrator.id);
      await expect(
        new SystemAccountService(
          testRepositories(scoped).systemAccount,
          scoped,
          withAuthTestFeatures(options),
        ).createSystemAccount({
          name: "Denied",
        }),
      ).rejects.toThrow(/session/i);
      await expect(
        new SystemApiKeyService(
          testRepositories(scoped).apiKey,
          testRepositories(scoped).systemAccount,
          scoped,
          withAuthTestFeatures(options),
          createTestApiKeyService(scoped, withAuthTestFeatures(options)),
          new SystemAccountService(
            testRepositories(scoped).systemAccount,
            scoped,
            withAuthTestFeatures(options),
          ),
        ).createSystemApiKey({
          systemAccountId: "00000000-0000-4000-8000-000000000001",
          name: "Denied",
        }),
      ).rejects.toThrow(/session/i);
    });
  });

  it("rejects disabled administration and missing human sessions despite administrator context", async () => {
    await harness.asAdministrator(async (accounts, _keys, em) => {
      await expect(
        new SystemApiKeyService(
          testRepositories(em).apiKey,
          testRepositories(em).systemAccount,
          em,
          { features: { apiKey: { enabled: true, system: true } } },
          createTestApiKeyService(em, {
            features: { apiKey: { enabled: true, system: true } },
          }),
          new SystemAccountService(testRepositories(em).systemAccount, em, {
            features: { apiKey: { enabled: true, system: true } },
          }),
        ).getSystemApiKeyPermissions(),
      ).rejects.toThrow("Administration is disabled");
      RequestContext.delete(Session);
      await expect(
        accounts.createSystemAccount({ name: "No session" }),
      ).rejects.toThrow(/administrator session/i);
    });
  });

  it("checks proposed platform workspace changes before committing them", async () => {
    const { orm, otherWorkspace, asAdministrator } = harness;
    const configuration: AuthModuleOptions = {
      ...options,
      buildAbility: ({ builder: { cannot } }) => {
        cannot("update-any", Workspace, { name: "Blocked" });
      },
    };
    await asAdministrator(async (_accounts, _keys, em) => {
      createTestAuthContext(
        undefined,
        withAuthTestFeatures(configuration),
      ).refresh();
      await expect(
        new WorkspaceService(
          testRepositories(em).workspace,
          testRepositories(em).workspaceMember,
          em,
          configuration,
          createTestAuthContext(em, configuration),
        ).updatePlatformWorkspace(otherWorkspace.id, { name: "Blocked" }),
      ).rejects.toThrow(/not allowed/i);
    });
    expect(
      (await orm.em.fork().findOneOrFail(Workspace, otherWorkspace.id)).name,
    ).toBe("Second tenant");
  });

  it("isolates system account rows and other credentials under request-role RLS", async () => {
    const { orm, issue, withKey } = harness;
    const issued = await issue();
    await withKey(issued.apiKey, async (em) => {
      expect(await em.find(SystemAccount, {})).toEqual([]);
      expect(await em.find(ApiKey, {})).toEqual([]);
      await em.execute(
        "update api_key set permissions = array['user:delete'] where id = ?",
        [issued.entity.id],
      );
      await em.nativeDelete(ApiKey, issued.entity.id);
      await expect(
        em.execute(
          "insert into api_key (id, name, key, owner_type, owner_id) values (gen_random_uuid(), 'Denied', ?, 'system_account', ?)",
          [randomUUID(), issued.account.id],
        ),
      ).rejects.toThrow(/row.level security/i);
    });
    const stored = await orm.em.fork().findOneOrFail(ApiKey, issued.entity.id);
    expect(stored.permissions).toEqual(["user:read", "workspace:read-any"]);
    const authentication = new ApiKeyAuthenticationService(
      testRepositories(
        orm.em.fork({
          session: {
            role: "authenticated",
          },
        }),
      ).apiKey,
      testRepositories(
        orm.em.fork({
          session: {
            role: "authenticated",
          },
        }),
      ).systemAccount,
      testRepositories(
        orm.em.fork({
          session: {
            role: "authenticated",
          },
        }),
      ).user,
      testRepositories(
        orm.em.fork({
          session: {
            role: "authenticated",
          },
        }),
      ).workspaceMember,
      orm.em.fork({
        session: {
          role: "authenticated",
        },
      }),
      withAuthTestFeatures(options),
    );
    await authentication.captureUsage(stored)();
    expect(
      (await orm.em.fork().findOneOrFail(ApiKey, stored.id)).lastUsedAt,
    ).toBeInstanceOf(Date);
  });

  it.each(["user", "workspace_member", "system_account"])(
    "enforces foreign-key integrity for %s keys on insert",
    async (type) => {
      const em = harness.orm.em.fork();
      const plaintext = randomUUID();
      await expect(
        em.execute(
          "insert into api_key (id, name, key, owner_type, owner_id) values (gen_random_uuid(), 'Missing owner key', ?, ?, ?)",
          [hashApiKey(plaintext), type, "00000000-0000-4000-8000-999999999999"],
        ),
      ).rejects.toThrow(/foreign key/i);
    },
  );
});
