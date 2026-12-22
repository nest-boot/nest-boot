import { ref } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, NotFoundException } from "@nestjs/common";

import {
  apiKeyTest,
  createService,
  createTestUser,
} from "../../../test/fixtures/api-key-service.fixture.js";
import {
  createTestApiKeyService,
  createTestAuthContext,
} from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { SystemAccountService } from "../../admin/services/system-account.service.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { SystemApiKeyService } from "./system-api-key.service.js";

/**
 * Builds a human administrator with a field-level credential restriction.
 * @param field - Field the administrator cannot write.
 * @returns Services and persistence mocks for a credential creation request.
 */
function fixture(field: string) {
  const { em, authorization, writeQuery } = createService();
  authorization.authorize.mockRestore();
  const user = Object.assign(createTestUser(), { roles: ["admin"] });
  RequestContext.set(User, user);
  RequestContext.set(
    Session,
    Object.assign(persistedEntity(new Session()), { user }),
  );
  const options = withAuthTestFeatures({
    buildAbility: ({ builder: { cannot } }) => {
      cannot("write", SystemApiKey, [field]);
    },
  } satisfies AuthModuleOptions);
  createTestAuthContext(em, options).refresh();
  const account = Object.assign(persistedEntity(new SystemAccount()), {
    name: "Account",
    enabled: true,
    permissions: ["admin.user:read"],
  });
  em.findOne.mockResolvedValue(account);
  return {
    em,
    writeQuery,
    account,
    service: new SystemApiKeyService(
      testRepositories(em).systemApiKey,
      testRepositories(em).systemAccount,
      em,
      options,
      createTestApiKeyService(em, options),
      new SystemAccountService(testRepositories(em).systemAccount, em, options),
    ),
  };
}

for (const field of ["name", "permissions", "expiresAt", "prefix"]) {
  apiKeyTest(
    `rejects ${field} restrictions before persisting a system key`,
    async () => {
      const { em, account, service } = fixture(field);
      await expect(
        service.createSystemApiKey({
          systemAccountId: account.id,
          name: "Denied",
          permissions: ["admin.user:read"],
          expiresAt: new Date(Date.now() + 60_000),
          prefix: "custom_",
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(em.persist.mock.calls).toHaveLength(0);
      expect(em.flush.mock.calls).toHaveLength(0);
    },
  );
}

for (const field of ["expiresAt", "prefix"]) {
  apiKeyTest(
    `allows the server default when restricted ${field} is omitted`,
    async () => {
      const { account, service } = fixture(field);
      const created = await service.createSystemApiKey({
        systemAccountId: account.id,
        name: "Default",
        permissions: ["admin.user:read"],
      });
      expect(created.entity.expiresAt).toBeNull();
      expect(created.entity.prefix).toBe("sys_");
    },
  );
}

apiKeyTest("checks an explicitly null expiration before creation", async () => {
  const { em, account, service } = fixture("expiresAt");
  await expect(
    service.createSystemApiKey({
      systemAccountId: account.id,
      name: "Unlimited",
      expiresAt: null,
    }),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(em.persist.mock.calls).toHaveLength(0);
});

apiKeyTest(
  "rejects permission inspection and updates when the owning system account is concurrently deleted or missing",
  async () => {
    const { em, account, service } = fixture("prefix");
    const key = Object.assign(persistedEntity(new SystemApiKey()), {
      systemAccount: ref(SystemAccount, account),
      name: "System key",
    });
    em.findOne.mockImplementation((entity: unknown) =>
      Promise.resolve(entity === SystemApiKey ? key : null),
    );
    await expect(
      service.getSystemApiKeyPermissions("missing-account"),
    ).rejects.toThrow(new NotFoundException("System account not found"));
    await expect(
      service.getSystemApiKeyPermissions(undefined, key.id),
    ).rejects.toThrow(new NotFoundException("System account not found"));
    await expect(
      service.updateSystemApiKey(key.id, { name: "Renamed" }),
    ).rejects.toThrow(new NotFoundException("System account not found"));
  },
);

/**
 * Provides a stored credential and its owning account for scoped lookups.
 * @returns The stored key, account, service and persistence mocks.
 */
function existingKeyFixture() {
  const { em, account, service, writeQuery } = fixture("prefix");
  const key = Object.assign(persistedEntity(new SystemApiKey()), {
    systemAccount: ref(SystemAccount, account),
    name: "System key",
    permissions: ["admin.user:read"],
    revokedAt: null,
  });
  em.findOne.mockImplementation((entity: unknown) =>
    Promise.resolve(entity === SystemApiKey ? key : account),
  );
  return { em, account, key, service, writeQuery };
}

apiKeyTest("reads, renames and revokes a stored system key", async () => {
  const { key, service, writeQuery } = existingKeyFixture();
  await expect(service.getSystemApiKey(key.id)).resolves.toMatchObject({
    id: key.id,
    kind: "system_account",
    name: key.name,
  });
  await expect(
    service.updateSystemApiKey(key.id, { name: "Renamed" }),
  ).resolves.toMatchObject({ id: key.id, name: "Renamed" });
  await expect(service.revokeSystemApiKey(key.id)).resolves.toMatchObject({
    id: key.id,
    revokedAt: expect.any(Date),
  });
  expect(writeQuery.execute).toHaveBeenCalledTimes(2);
});

apiKeyTest("rejects user keys in system key operations", async () => {
  const { em, account, key, service, writeQuery } = existingKeyFixture();
  const personal = Object.assign(persistedEntity(new UserApiKey()), {
    id: key.id,
  });
  em.findOne.mockResolvedValue(personal);
  const missing = new NotFoundException("System account API key not found");
  await expect(service.getSystemApiKey(key.id)).resolves.toBeNull();
  await expect(
    service.getSystemApiKeyPermissions(undefined, key.id),
  ).rejects.toThrow(missing);
  await expect(service.revokeSystemApiKey(key.id)).rejects.toThrow(missing);

  // Return the foreign subtype when the update reloads the key under lock.
  em.findOne.mockResolvedValueOnce(key).mockResolvedValueOnce(account);
  await expect(
    service.updateSystemApiKey(key.id, { name: "Renamed" }),
  ).rejects.toThrow(missing);
  expect(writeQuery.execute).not.toHaveBeenCalled();
});
