import { EntityManager, ref } from "@mikro-orm/core";
import { UnauthorizedException } from "@nestjs/common";
import * as fc from "fast-check";

import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { ApiKey } from "../entities/api-key.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { hashApiKey } from "../utils/hash-api-key.util.js";
import { ApiKeyAuthenticationService } from "./api-key-authentication.service.js";

/**
 * @param scope - Scope of the credential returned by the hash lookup.
 * @param options - Auth features for this service instance.
 * @returns Isolated identity, persistence mocks, and services for the test.
 */
function fixture(
  scope: "user" | "member" | "system" = "user",
  options: AuthModuleOptions = withAuthTestFeatures({
    features: { workspace: { enabled: true } },
  }),
) {
  const user = persistedEntity(new User());
  const workspace = persistedEntity(new Workspace());
  const userKey = Object.assign(persistedEntity(new UserApiKey()), {
    user: ref(User, user),
  });
  const member: WorkspaceMember = Object.assign(
    persistedEntity(new WorkspaceMember()),
    {
      user: ref(User, user),
      workspace: ref(Workspace, workspace),
    },
  );
  const memberKey = Object.assign(persistedEntity(new WorkspaceApiKey()), {
    member: ref(WorkspaceMember, member),
  });
  const systemAccount = persistedEntity(new SystemAccount());
  const systemKey = Object.assign(persistedEntity(new SystemApiKey()), {
    systemAccount: ref(SystemAccount, systemAccount),
  });
  const key = { user: userKey, member: memberKey, system: systemKey }[scope];
  const identities = { user, member, system: systemAccount };
  const em = {
    nativeUpdate: vi.fn().mockResolvedValue(1),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext: vi.fn(),
    findOne: vi.fn(
      (
        entity: object,
      ): Promise<ApiKey | User | WorkspaceMember | SystemAccount | null> =>
        Promise.resolve(
          entity === ApiKey
            ? key
            : entity === User
              ? identities.user
              : entity === WorkspaceMember
                ? identities.member
                : identities.system,
        ),
    ),
  };
  return {
    user,
    member,
    workspace,
    key,
    identities,
    systemAccount,
    em,
    service: new ApiKeyAuthenticationService(
      testRepositories(em).apiKey,
      testRepositories(em).systemAccount,
      testRepositories(em).user,
      testRepositories(em).workspaceMember,
      em as unknown as EntityManager,
      options,
    ),
  };
}

describe("API-key authentication", () => {
  it("restores a job's key by ID without recording a login and observes revocation", async () => {
    const { service, key, user, em } = fixture();
    await expect(service.restore(key.id)).resolves.toMatchObject({ user });
    expect(em.findOne).toHaveBeenCalledWith(
      ApiKey,
      { id: key.id },
      { refresh: true },
    );
    expect(em.nativeUpdate).not.toHaveBeenCalled();
    key.revokedAt = new Date();
    await expect(service.restore(key.id)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it.each(["user", "service-account"])(
    "resolves the member identity of a %s key and rejects disabled members",
    async (kind) => {
      const { service, member, user, workspace } = fixture("member");
      if (kind === "service-account") {
        member.type = WorkspaceMemberType.SERVICE_ACCOUNT;
        member.user = null;
      }
      await expect(service.validate("key")).resolves.toMatchObject({
        member,
        workspace,
        user: kind === "user" ? user : null,
      });
      member.status = "DISABLED";
      await expect(service.validate("key")).rejects.toThrow("Invalid API key");
    },
  );
  it.each([undefined, null, "", "unknown", "constructor", "__proto__"])(
    "rejects an invalid kind (%j) even on a user key with a valid relation",
    async (kind) => {
      const { service, key, em } = fixture();
      Object.assign(key, { kind });
      await expect(service.validate("key")).rejects.toThrow(
        new UnauthorizedException("Invalid API key"),
      );
      expect(em.findOne).toHaveBeenCalledOnce();
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );
  it("rejects member keys while their login user is banned", async () => {
    const { service, user } = fixture("member");
    user.banned = true;
    await expect(service.validate("key")).rejects.toThrow("Invalid API key");
    user.banExpiresAt = new Date(0);
    await expect(service.validate("key")).resolves.toMatchObject({ user });
  });
  it("fails closed for missing and unknown credentials", async () => {
    const { service, em } = fixture();
    await expect(service.validate("")).rejects.toThrow("Missing API key");
    expect(em.findOne).not.toHaveBeenCalled();
    em.findOne.mockResolvedValueOnce(null);
    await expect(service.validate("unknown")).rejects.toThrow(
      "Invalid API key",
    );
  });
  for (const [scope, owner, relation, feature] of [
    ["user", User, "user", "user"],
    ["member", WorkspaceMember, "member", "workspace"],
    ["system", SystemAccount, "systemAccount", "system"],
  ] as const) {
    it(`authenticates a ${scope} key by hash with a fresh owner lookup`, async () => {
      const { service, key, em, identities } = fixture(scope);
      key.key = hashApiKey("plaintext");
      const result = await service.validate("plaintext");
      const { apiKey } = result;
      expect(result).toHaveProperty(relation, identities[scope]);
      expect(apiKey).toBeInstanceOf(key.constructor);
      expect(apiKey.id).toBe(key.id);
      expect(apiKey).not.toHaveProperty("key");
      expect(key.key).toBe(hashApiKey("plaintext"));
      expect(em.findOne).toHaveBeenCalledWith(
        ApiKey,
        {
          key: hashApiKey("plaintext"),
        },
        { refresh: true },
      );
      expect(em.findOne).toHaveBeenCalledWith(owner, identities[scope].id, {
        refresh: true,
        ...(scope === "member" ? { populate: ["workspace", "user"] } : {}),
      });
      expect(em.findOne).toHaveBeenCalledTimes(2);
      expect(em.nativeUpdate).toHaveBeenCalledExactlyOnceWith(
        ApiKey,
        {
          id: key.id,
          revokedAt: null,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: expect.any(Date) } }],
        },
        { lastUsedAt: expect.any(Date) },
        undefined,
      );
    });
    it(`authenticates a plain ${scope} record by kind and restores its CASL subject`, async () => {
      const { service, key, identities } = fixture(scope);
      const Entity = key.constructor;
      Object.setPrototypeOf(key, Object.prototype);
      const result = await service.validate("plaintext");
      expect(result).toHaveProperty(relation, identities[scope]);
      expect(result.apiKey).toBeInstanceOf(Entity);
      expect(result.apiKey.kind).toBe(key.kind);
      expect(result.apiKey).not.toHaveProperty("key");
    });
    it(`rejects a disabled ${scope} scope before looking up its identity`, async () => {
      const { service, em } = fixture(
        scope,
        withAuthTestFeatures({
          features: {
            workspace: { enabled: true },
            apiKey: { [feature]: { enabled: false } },
          },
        }),
      );
      await expect(service.validate("key")).rejects.toThrow("Invalid API key");
      expect(em.findOne).toHaveBeenCalledOnce();
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    });

    it(`rejects a ${scope} key with a missing relation`, async () => {
      const { service, key, em } = fixture(scope);
      Reflect.deleteProperty(key, relation);
      await expect(service.validate("key")).rejects.toThrow("Invalid API key");
      expect(em.findOne).toHaveBeenCalledOnce();
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    });

    it(`rejects a concurrently deleted ${scope} identity without updating usage`, async () => {
      const { service, key, em } = fixture(scope);
      em.findOne.mockResolvedValueOnce(key).mockResolvedValueOnce(null);
      await expect(service.validate("key")).rejects.toThrow("Invalid API key");
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    });
  }

  it("accepts only live keys and never records usage for revoked or expired keys", async () => {
    const now = Date.UTC(2026, 0, 1);
    vi.useFakeTimers({ now, toFake: ["Date"] });
    try {
      await fc.assert(
        fc.property(
          fc.constantFrom("user", "member", "system"),
          fc.boolean(),
          fc.option(fc.integer({ min: -86400000, max: 86400000 })),
          async (scope, revoked, remainingMs) => {
            const { service, key, em } = fixture(scope);
            key.revokedAt = revoked ? new Date(now - 1) : null;
            key.expiresAt =
              remainingMs === null ? null : new Date(now + remainingMs);
            if (revoked || (remainingMs !== null && remainingMs <= 0)) {
              await expect(service.validate("key")).rejects.toThrow(
                revoked ? "API key is revoked" : "API key has expired",
              );
              expect(em.findOne).toHaveBeenCalledOnce();
              expect(em.nativeUpdate).not.toHaveBeenCalled();
            } else {
              await expect(service.validate("key")).resolves.toMatchObject({
                apiKey: { id: key.id },
              });
              expect(em.nativeUpdate).toHaveBeenCalledOnce();
            }
          },
        ),
        {
          numRuns: 30,
          examples: [
            ["user", false, 0],
            ["member", false, 1],
            ["system", true, null],
          ],
        },
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects a disabled system account", async () => {
    const { service, systemAccount, em } = fixture("system");
    systemAccount.enabled = false;
    await expect(service.validate("key")).rejects.toThrow("Invalid API key");
    expect(em.nativeUpdate).not.toHaveBeenCalled();
  });

  it.each([WorkspaceMemberType.USER, WorkspaceMemberType.SERVICE_ACCOUNT])(
    "rejects a %s membership with an inconsistent login relation",
    async (type) => {
      const { service, member, em } = fixture("member");
      member.type = type;
      if (type === WorkspaceMemberType.USER) {
        member.user = null;
      }
      await expect(service.validate("key")).rejects.toThrow("Invalid API key");
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );

  it("propagates database lookup failures without changing the credential", async () => {
    const { service, em, key: userKey } = fixture();
    em.findOne.mockImplementation((entity: object) =>
      entity === ApiKey
        ? Promise.resolve(userKey)
        : Promise.reject(new Error("database unavailable")),
    );
    await expect(service.validate("key")).rejects.toThrow(
      "database unavailable",
    );
    expect(em.nativeUpdate).not.toHaveBeenCalled();
  });
  it("rejects active user bans but permits expired bans", async () => {
    const { service, user } = fixture();
    user.banned = true;
    await expect(service.validate("user")).rejects.toThrow("Invalid API key");
    user.banExpiresAt = new Date(0);
    await expect(service.validate("user")).resolves.toMatchObject({ user });
  });
  it("retains usage metadata when persistence fails", async () => {
    const { service, em, key: userKey } = fixture();
    const before = {
      lastUsedAt: userKey.lastUsedAt,
      updatedAt: userKey.updatedAt,
    };
    em.nativeUpdate.mockRejectedValueOnce(new Error("Usage write failed"));
    await expect(service.validate("key")).rejects.toThrow("Usage write failed");
    expect(userKey).toMatchObject(before);
  });
  it("rejects a key that became inactive after its owner was validated", async () => {
    const { service, em, key: userKey } = fixture();
    em.nativeUpdate.mockResolvedValueOnce(0);
    await expect(service.validate("key")).rejects.toThrow(
      new UnauthorizedException("Invalid API key"),
    );
    expect(userKey.lastUsedAt).toBeNull();
  });
});

describe("optional workspace behavior", () => {
  it.each([
    {},
    { features: { apiKey: {} } },
    { features: { apiKey: { user: { enabled: false } } } },
  ])(
    "rejects disabled credentials before querying persistence (%j)",
    async (options) => {
      const { em, service } = fixture("user", options);
      await expect(service.validate("personal-key")).rejects.toThrow(
        "API keys are disabled",
      );
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );

  it("authenticates user keys without touching optional member tables", async () => {
    const { service, user, key, em } = fixture("user", {
      features: { apiKey: { user: { enabled: true } } },
    });
    await expect(service.validate("personal-key")).resolves.toMatchObject({
      user,
      apiKey: { id: key.id },
    });
    expect(em.findOne).toHaveBeenCalledTimes(2);
    expect(em.findOne).toHaveBeenLastCalledWith(User, user.id, {
      refresh: true,
    });
  });
});
