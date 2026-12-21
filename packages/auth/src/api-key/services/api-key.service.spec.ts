import { ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";

import {
  apiKeyTest,
  createService,
  createTestApiKey,
  createTestUser,
  createTestWorkspace,
} from "../../../test/fixtures/api-key-service.fixture.js";
import { createTestApiKeyService } from "../../../test/fixtures/auth-context.fixture.js";
import { stageIdentity } from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { AuthAbility } from "../../common/auth.ability.js";
import { omitCredentials } from "../../common/utils/omit-credentials.util.js";
import { User } from "../../core/entities/user.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";
import { getCurrentApiKey } from "../utils/get-current-api-key.util.js";

apiKeyTest(
  "writes native credential fields and publishes a detached ORM identity without its hash",
  async () => {
    const { em, writeQuery } = createService();
    const options = withAuthTestFeatures({});
    const user = createTestUser();
    const record = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, user),
      key: "persisted-hash",
      name: "Original",
      permissions: ["user-api-key:read"],
    });
    stageIdentity({ user, apiKey: omitCredentials(record, ["key"]) });
    const before = getCurrentApiKey();
    const condition = {
      id: record.id,
      name: "Original",
    };
    em.applyFilters.mockResolvedValueOnce(condition);
    writeQuery.execute.mockImplementationOnce(() => {
      expect(getCurrentApiKey()).toBe(before);
      expect(before?.name).toBe("Original");
      return Promise.resolve({ updatedAt: new Date() });
    });
    const updated = await createTestApiKeyService(em, options).update(
      record,
      { name: "Renamed" },
      undefined,
    );
    expect(updated).not.toBe(record);
    expect(record.name).toBe("Original");
    expect(writeQuery.update).toHaveBeenCalledWith({
      name: "Renamed",
      searchableName: "renamed",
      lastModifiedAt: expect.any(Date),
      lastModifiedByUser: user.id,
    });
    expect(em.applyFilters).toHaveBeenCalledWith(
      UserApiKey,
      { id: record.id, revokedAt: null },
      {},
      "update",
    );
    expect(writeQuery.where).toHaveBeenCalledWith(condition);
    expect(writeQuery.returning).toHaveBeenCalledWith("updatedAt");
    expect(updated).toBeInstanceOf(UserApiKey);
    const identity = getCurrentApiKey();
    expect(identity).toBeInstanceOf(UserApiKey);
    expect(identity).not.toBe(record);
    expect(identity).toMatchObject({ id: record.id, name: "Renamed" });
    expect(identity).not.toHaveProperty("key");
    expect(identity).toHaveProperty("isInitialized");
    record.permissions.push("later:grant");
    expect(identity?.permissions).toEqual(["user-api-key:read"]);
  },
);

apiKeyTest(
  "retains native input fields and the previous identity when persistence fails",
  async () => {
    const { em, writeQuery } = createService();
    const user = createTestUser();
    const record = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, user),
      key: "persisted-hash",
      name: "Original",
      permissions: ["user-api-key:read"],
    });
    stageIdentity({ user, apiKey: omitCredentials(record, ["key"]) });
    const before = getCurrentApiKey();
    writeQuery.execute.mockRejectedValueOnce(new Error("Write failed"));
    await expect(
      createTestApiKeyService(em, withAuthTestFeatures({})).update(
        record,
        { name: "Denied" },
        ["user-api-key:write"],
      ),
    ).rejects.toThrow("Write failed");
    expect(record).toMatchObject({
      name: "Original",
      permissions: ["user-api-key:read"],
      key: "persisted-hash",
    });
    expect(getCurrentApiKey()).toBe(before);
    expect(RequestContext.get(User)).toBe(user);
  },
);

for (const [Entity, Owner, relation, subject] of [
  [UserApiKey, User, "user", "UserApiKey"],
  [WorkspaceApiKey, WorkspaceMember, "member", "WorkspaceApiKey"],
  [SystemApiKey, SystemAccount, "systemAccount", "SystemApiKey"],
] as const) {
  apiKeyTest(
    `rejects edits outside the authorized ${subject} fields before writing`,
    async () => {
      const { em, authorization, writeQuery } = createService();
      authorization.authorize.mockRestore();
      const record = Object.assign(persistedEntity(new Entity()), {
        [relation]: ref(new Owner()),
        name: "Original",
        permissions: [],
      });
      RequestContext.set(
        AuthAbility,
        new AuthAbility([{ action: "write", subject, fields: ["name"] }]),
      );
      await expect(
        createTestApiKeyService(em).update(
          record,
          { permissions: ["user:read"] },
          ["user:read"],
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(writeQuery.execute.mock.calls).toHaveLength(0);
      expect(em.persist.mock.calls).toHaveLength(0);
      expect(record.permissions).toEqual([]);
    },
  );
}

apiKeyTest(
  "clears an active request when its key has already been revoked",
  async () => {
    const { em, writeQuery } = createService();
    const user = createTestUser();
    const record = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, user),
    });
    stageIdentity({ user, apiKey: omitCredentials(record, ["key"]) });
    record.revokedAt = new Date();
    await createTestApiKeyService(em).revoke(record);
    expect(getCurrentApiKey()).toBeNull();
    expect(RequestContext.get(User)).toBeUndefined();
    expect(writeQuery.execute.mock.calls).toHaveLength(0);
  },
);

apiKeyTest(
  "rejects an update when the key disappears between lookup and persistence",
  async () => {
    const { em, writeQuery } = createService();
    const user = createTestUser();
    const record = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, user),
      name: "Original",
    });
    stageIdentity({ user, apiKey: omitCredentials(record, ["key"]) });
    const before = getCurrentApiKey();
    writeQuery.execute.mockResolvedValueOnce(0);
    await expect(
      createTestApiKeyService(em).update(
        record,
        { name: "Missing" },
        undefined,
      ),
    ).rejects.toThrow("API key not found");
    expect(record.name).toBe("Original");
    expect(getCurrentApiKey()).toBe(before);
  },
);

apiKeyTest(
  "rejects updating an already revoked key or a key revoked concurrently during persistence",
  async () => {
    const { em, writeQuery } = createService();
    const user = createTestUser();
    const alreadyRevoked = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, user),
      name: "Revoked",
      revokedAt: new Date(),
    });
    await expect(
      createTestApiKeyService(em).update(
        alreadyRevoked,
        { name: "Denied" },
        undefined,
      ),
    ).rejects.toThrow("API key is revoked");
    expect(writeQuery.execute.mock.calls).toHaveLength(0);

    const active = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, user),
      name: "Active",
    });
    writeQuery.execute.mockResolvedValueOnce(undefined);
    em.findOne.mockResolvedValueOnce(
      Object.assign(new UserApiKey(), active, { revokedAt: new Date() }),
    );
    await expect(
      createTestApiKeyService(em).update(
        active,
        { name: "Concurrent" },
        undefined,
      ),
    ).rejects.toThrow("API key is revoked");
  },
);

apiKeyTest(
  "records workspace-member or null audit actors and preserves concurrent revocation metadata",
  async () => {
    const { em, writeQuery } = createService();
    const memberOwner = Object.assign(new WorkspaceMember(), {
      id: "member-owner",
    });
    const memberActor = Object.assign(new WorkspaceMember(), {
      id: "member-actor",
    });
    const memberKey = Object.assign(persistedEntity(new WorkspaceApiKey()), {
      member: ref(WorkspaceMember, memberOwner),
      name: "Workspace key",
    });
    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const updatedWithActor = await createTestApiKeyService(em).update(
      memberKey,
      { name: "Updated by member" },
      undefined,
      { workspaceMember: memberActor },
    );
    expect(updatedWithActor.lastModifiedBy?.id).toBe(memberActor.id);

    // Null actor when neither explicit actor nor RequestContext actor exists
    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const updatedWithoutActor = await createTestApiKeyService(em).update(
      memberKey,
      { name: "Updated anonymously" },
      undefined,
      { workspaceMember: null },
    );
    expect(updatedWithoutActor.lastModifiedBy).toBeNull();

    // Concurrent revocation winner preserves first timestamp and actor
    const firstRevokedAt = new Date("2026-03-01T00:00:00.000Z");
    writeQuery.execute.mockResolvedValueOnce(undefined);
    em.findOne.mockResolvedValueOnce(
      Object.assign(new WorkspaceApiKey(), memberKey, {
        revokedAt: firstRevokedAt,
        lastModifiedAt: null,
        revokedByWorkspaceMember: ref(WorkspaceMember, memberActor),
        lastModifiedByWorkspaceMember: ref(WorkspaceMember, memberActor),
      }),
    );
    const concurrentlyRevoked =
      await createTestApiKeyService(em).revoke(memberKey);
    expect(concurrentlyRevoked.revokedAt).toEqual(firstRevokedAt);
    expect(concurrentlyRevoked.lastModifiedAt).toBeNull();
    expect(concurrentlyRevoked.revokedBy?.id).toBe(memberActor.id);
    expect(concurrentlyRevoked.lastModifiedBy?.id).toBe(memberActor.id);

    // User/system scope with omitted or explicit null user actor in update and revoke
    RequestContext.delete(User);
    RequestContext.delete(WorkspaceMember);
    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const revokedMemberWithActor = await createTestApiKeyService(em).revoke(
      memberKey,
      { workspaceMember: memberActor },
    );
    expect(revokedMemberWithActor.revokedBy?.id).toBe(memberActor.id);

    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const revokedMemberWithoutActor =
      await createTestApiKeyService(em).revoke(memberKey);
    expect(revokedMemberWithoutActor.revokedBy).toBeNull();

    const systemOwner = Object.assign(new SystemAccount(), {
      id: "sys-owner",
    });
    const systemKey = Object.assign(persistedEntity(new SystemApiKey()), {
      systemAccount: ref(SystemAccount, systemOwner),
      name: "System key",
    });
    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const updatedSystemWithoutUser = await createTestApiKeyService(em).update(
      systemKey,
      { name: "System key v2" },
      undefined,
    );
    expect(updatedSystemWithoutUser.lastModifiedBy).toBeNull();

    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const revokedSystemWithoutUser = await createTestApiKeyService(em).revoke(
      systemKey,
      { user: null },
    );
    expect(revokedSystemWithoutUser.revokedBy).toBeNull();
    expect(revokedSystemWithoutUser.lastModifiedBy).toBeNull();

    writeQuery.execute.mockResolvedValueOnce({ updatedAt: new Date() });
    const revokedSystemFromEmptyContext =
      await createTestApiKeyService(em).revoke(systemKey);
    expect(revokedSystemFromEmptyContext.revokedBy).toBeNull();
  },
);

for (const operation of ["update", "revoke"] as const) {
  apiKeyTest(
    `rejects self-${operation} in an external transaction before persistence`,
    async () => {
      const { em, writeQuery } = createService();
      const user = createTestUser();
      const record = Object.assign(persistedEntity(new UserApiKey()), {
        user: ref(User, user),
        name: "Original",
      });
      stageIdentity({ user, apiKey: omitCredentials(record, ["key"]) });
      const identity = getCurrentApiKey();
      em.isInTransaction.mockReturnValue(true);
      const service = createTestApiKeyService(em);
      await expect(
        operation === "update"
          ? service.update(record, { name: "Denied" }, undefined)
          : service.revoke(record),
      ).rejects.toThrow(
        "Change the current API key outside an active transaction",
      );
      expect(writeQuery.execute.mock.calls).toHaveLength(0);
      expect(em.flush.mock.calls).toHaveLength(0);
      expect(record.name).toBe("Original");
      expect(getCurrentApiKey()).toBe(identity);
      expect(RequestContext.get(User)).toBe(user);
    },
  );
}

for (const mismatch of ["class", "kind"]) {
  apiKeyTest(
    `rejects a mismatched ${mismatch} before reading or modifying scoped keys`,
    async () => {
      const { em, service, writeQuery } = createService();
      const user = createTestUser();
      const workspace = createTestWorkspace();
      const personal = Object.assign(persistedEntity(new UserApiKey()), {
        user: ref(User, user),
      });
      const member = createTestApiKey();

      if (mismatch === "class") {
        Object.setPrototypeOf(personal, WorkspaceApiKey.prototype);
        Object.setPrototypeOf(member, UserApiKey.prototype);
      } else {
        Object.assign(personal, { kind: "workspace_member" });
        Object.assign(member, { kind: "user" });
      }

      em.findOne.mockResolvedValue(personal);
      await expect(
        service.getUserApiKey(personal.id, user),
      ).resolves.toBeNull();
      await expect(service.revokeUserApiKey(personal.id)).rejects.toThrow(
        "API key not found",
      );

      em.findOne.mockResolvedValue(member);
      await expect(
        service.getWorkspaceApiKey(member.id, workspace),
      ).resolves.toBeNull();
      await expect(service.revokeWorkspaceApiKey(member.id)).rejects.toThrow(
        "API key not found",
      );
      expect(writeQuery.execute).not.toHaveBeenCalled();
    },
  );
}
