import { LockMode } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";
import { NotFoundException } from "@nestjs/common";

import {
  apiKeyTest,
  createService,
  createTestUser,
} from "../../../test/fixtures/api-key-service.fixture.js";
import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { withAuthTestFeatures } from "../../../test/fixtures/enabled-auth-features.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { testRepositories } from "../../../test/fixtures/repositories.fixture.js";
import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { Session } from "../../core/entities/session.entity.js";
import { User } from "../../core/entities/user.entity.js";
import { SystemAccountService } from "./system-account.service.js";

/**
 * Builds a human administrator context and mocked persistence for system accounts.
 * @returns System account service and mocked persistence helpers.
 */
function fixture() {
  const { em, authorization } = createService();
  em.nativeDelete = vi.fn().mockResolvedValue(1);
  authorization.authorize.mockRestore();
  const user = Object.assign(createTestUser(), { roles: ["admin"] });
  RequestContext.set(User, user);
  RequestContext.set(
    Session,
    Object.assign(persistedEntity(new Session()), { user }),
  );
  const options = withAuthTestFeatures({});
  createTestAuthContext(em, options).refresh();
  const account = Object.assign(persistedEntity(new SystemAccount()), {
    name: "Account",
    enabled: true,
    permissions: ["user:read"],
  });
  em.findOne.mockResolvedValue(account);
  return {
    em,
    account,
    service: new SystemAccountService(
      testRepositories(em).systemAccount,
      em,
      options,
    ),
  };
}

apiKeyTest(
  "deletes a locked system account without manually revoking API keys",
  async () => {
    const { em, account, service } = fixture();
    await expect(service.deleteSystemAccount(account.id)).resolves.toBe(
      account,
    );
    expect(em.findOne).toHaveBeenCalledWith(
      SystemAccount,
      { id: account.id },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    expect(em.nativeDelete).toHaveBeenCalledWith(
      SystemAccount,
      {
        id: account.id,
      },
      undefined,
    );
    expect(em.nativeUpdate).not.toHaveBeenCalled();
  },
);

apiKeyTest("rejects deleting a missing system account", async () => {
  const { em, account, service } = fixture();
  em.findOne.mockResolvedValue(null);
  await expect(service.deleteSystemAccount(account.id)).rejects.toThrow(
    new NotFoundException("System account not found"),
  );
  expect(em.nativeDelete).not.toHaveBeenCalled();
  expect(em.nativeUpdate).not.toHaveBeenCalled();
});
