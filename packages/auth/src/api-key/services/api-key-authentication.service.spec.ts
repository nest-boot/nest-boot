import { EntityManager, ref } from "@mikro-orm/core";
import { UnauthorizedException } from "@nestjs/common";

import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { User } from "../../core/entities/user.entity.js";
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
 * Returns isolated identity, persistence mocks, and services for the test.
 * @returns Isolated identity, persistence mocks, and services for the test.
 */
function fixture() {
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
  const identities = {
    user: user as User | null,
    member: member as WorkspaceMember | null,
    system: systemAccount as SystemAccount | null,
  };
  const rows = {
    user: userKey as ApiKey | null,
    member: memberKey as ApiKey | null,
    system: null as ApiKey | null,
  };
  const em = {
    nativeUpdate: vi.fn().mockResolvedValue(1),
    getContext: vi.fn().mockReturnThis(),
    getSessionContext: vi.fn(),
    findOne: vi.fn((entity: object) =>
      Promise.resolve(
        entity === ApiKey
          ? (rows.user ?? rows.member ?? rows.system)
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
    userKey,
    memberKey,
    rows,
    identities,
    systemAccount,
    systemKey,
    em,
    service: new ApiKeyAuthenticationService(
      testRepositories(em).apiKey,
      testRepositories(em).systemAccount,
      testRepositories(em).user,
      testRepositories(em).workspaceMember,
      em as unknown as EntityManager,
      withAuthTestFeatures({ features: { workspace: { enabled: true } } }),
    ),
  };
}

describe("API-key authentication", () => {
  it.each(["user", "service-account"])(
    "resolves the member identity of a %s key and rejects disabled members",
    async (kind) => {
      const { service, rows, member, user, workspace } = fixture();
      rows.user = null;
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
  it("rejects an unrecognized prototype even with a valid user relation", async () => {
    const { service, rows, userKey, em } = fixture();
    rows.user = Object.assign(
      Object.create(ApiKey.prototype) as ApiKey,
      userKey,
    );
    await expect(service.validate("key")).rejects.toThrow("Invalid API key");
    expect(em.findOne).toHaveBeenCalledOnce();
    expect(em.nativeUpdate).not.toHaveBeenCalled();
  });
  it("rejects member keys while their login user is banned", async () => {
    const { service, rows, user } = fixture();
    rows.user = null;
    user.banned = true;
    await expect(service.validate("key")).rejects.toThrow("Invalid API key");
    user.banExpiresAt = new Date(0);
    await expect(service.validate("key")).resolves.toMatchObject({ user });
  });
  it("fails closed for missing and unknown credentials", async () => {
    const { service, rows, em } = fixture();
    await expect(service.validate("")).rejects.toThrow("Missing API key");
    expect(em.findOne).not.toHaveBeenCalled();
    rows.user = null;
    rows.member = null;
    await expect(service.validate("unknown")).rejects.toThrow(
      "Invalid API key",
    );
  });
  for (const scope of ["user", "member"] as const) {
    it(`authenticates a ${scope} key by hash with a fresh owner lookup`, async () => {
      const { service, rows, em, userKey, memberKey } = fixture();
      rows[scope === "user" ? "member" : "user"] = null;
      const key = scope === "user" ? userKey : memberKey;
      key.key = hashApiKey("plaintext");
      const { apiKey } = await service.validate("plaintext");
      expect(apiKey).toBeInstanceOf(key.constructor);
      expect(apiKey.id).toBe(key.id);
      expect(apiKey).not.toHaveProperty("key");
      expect(key.key).toBe(hashApiKey("plaintext"));
      expect(em.findOne).toHaveBeenCalledWith(
        ApiKey,
        {
          key: hashApiKey("plaintext"),
        },
        { refresh: true, exclude: ["key"] },
      );
      expect(em.findOne).toHaveBeenCalledWith(
        scope === "user" ? User : WorkspaceMember,
        scope === "user" ? key?.user?.id : key?.member?.id,
        {
          refresh: true,
          ...(scope === "member" ? { populate: ["workspace", "user"] } : {}),
        },
      );
      expect(em.findOne).toHaveBeenCalledTimes(2);
      expect(em.nativeUpdate).toHaveBeenCalledExactlyOnceWith(
        ApiKey,
        {
          id: key?.id,
          revokedAt: null,
          $or: [{ expiresAt: null }, { expiresAt: { $gt: expect.any(Date) } }],
        },
        { lastUsedAt: expect.any(Date) },
        undefined,
      );
    });
    it.each(["revoked", "expired"])(
      `rejects %s ${scope} keys`,
      async (state) => {
        const { service, rows, userKey, memberKey, em } = fixture();
        rows[scope === "user" ? "member" : "user"] = null;
        const key = scope === "user" ? userKey : memberKey;
        if (state === "revoked") {
          key.revokedAt = new Date();
        } else {
          key.expiresAt = new Date(0);
        }
        await expect(service.validate("plaintext")).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
        expect(em.nativeUpdate).not.toHaveBeenCalled();
      },
    );
  }
  it.each(["user", "member", "system"] as const)(
    "rejects a concurrently deleted %s identity without updating usage",
    async (kind) => {
      const { service, rows, identities, systemKey, em } = fixture();
      rows.user = kind === "user" ? rows.user : null;
      rows.member = kind === "member" ? rows.member : null;
      rows.system = kind === "system" ? systemKey : null;
      identities[kind] = null;
      await expect(
        service.validate("missing-owner-key"),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );

  it("propagates database lookup failures without changing the credential", async () => {
    const { service, em, userKey } = fixture();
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
    const { service, rows, user, userKey } = fixture();
    rows.member = null;
    rows.user = userKey;
    user.banned = true;
    await expect(service.validate("user")).rejects.toThrow("Invalid API key");
    user.banExpiresAt = new Date(0);
    await expect(service.validate("user")).resolves.toMatchObject({ user });
  });
  it("retains usage metadata when persistence fails", async () => {
    const { service, em, userKey } = fixture();
    const before = {
      lastUsedAt: userKey.lastUsedAt,
      updatedAt: userKey.updatedAt,
    };
    em.nativeUpdate.mockRejectedValueOnce(new Error("Usage write failed"));
    await expect(service.validate("key")).rejects.toThrow("Usage write failed");
    expect(userKey).toMatchObject(before);
  });
  it("rejects a key that became inactive after its owner was validated", async () => {
    const { service, em, userKey } = fixture();
    em.nativeUpdate.mockResolvedValueOnce(0);
    await expect(service.validate("key")).rejects.toThrow(
      UnauthorizedException,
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
      const { em } = fixture();
      const service = new ApiKeyAuthenticationService(
        testRepositories(em).apiKey,
        testRepositories(em).systemAccount,
        testRepositories(em).user,
        testRepositories(em).workspaceMember,
        em as unknown as EntityManager,
        options,
      );
      await expect(service.validate("personal-key")).rejects.toThrow(
        "API keys are disabled",
      );
      expect(em.findOne).not.toHaveBeenCalled();
      expect(em.nativeUpdate).not.toHaveBeenCalled();
    },
  );

  it("authenticates user keys without touching optional member tables", async () => {
    const user = persistedEntity(new User());
    const key = Object.assign(persistedEntity(new UserApiKey()), {
      user,
    });
    const em = {
      nativeUpdate: vi.fn().mockResolvedValue(1),
      getContext: vi.fn().mockReturnThis(),
      getSessionContext: vi.fn(),
      findOne: vi.fn(
        (entity: object): Promise<User | ApiKey> =>
          Promise.resolve(entity === ApiKey ? key : user),
      ),
    };
    const service = new ApiKeyAuthenticationService(
      testRepositories(em).apiKey,
      testRepositories(em).systemAccount,
      testRepositories(em).user,
      testRepositories(em).workspaceMember,
      em as unknown as EntityManager,
      { features: { apiKey: { user: { enabled: true } } } },
    );
    await expect(service.validate("personal-key")).resolves.toMatchObject({
      user,
      apiKey: { id: key.id, user },
    });
    expect(em.findOne).toHaveBeenCalledWith(
      ApiKey,
      {
        key: hashApiKey("personal-key"),
      },
      { refresh: true, exclude: ["key"] },
    );
    expect(em.findOne).toHaveBeenCalledWith(User, user.id, { refresh: true });
    expect(em.nativeUpdate).toHaveBeenCalledTimes(1);
    em.findOne.mockResolvedValue(
      Object.assign(persistedEntity(new WorkspaceApiKey()), {
        member: persistedEntity(new WorkspaceMember()),
      }),
    );
    await expect(service.validate("member-key")).rejects.toThrow(
      "Invalid API key",
    );
    expect(em.findOne).toHaveBeenCalledTimes(3);
    expect(em.nativeUpdate).toHaveBeenCalledTimes(1);
  });
});
