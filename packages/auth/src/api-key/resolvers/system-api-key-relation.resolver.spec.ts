import { ref } from "@mikro-orm/core";
import { GraphQLEnumType } from "graphql";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import type { SystemAccountService } from "../../admin/services/system-account.service.js";
import { User } from "../../core/entities/user.entity.js";
import type { UserService } from "../../core/services/user.service.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKey } from "../entities/system-api-key.entity.js";
import { SystemApiKeyRelationResolver } from "./system-api-key-relation.resolver.js";

describe("SystemApiKeyRelationResolver", () => {
  beforeEach(() => {
    mockAuthorization();
  });

  it("filters supported permissions and resolves systemAccount and audit user relations", async () => {
    const account = persistedEntity(new SystemAccount());
    const creator = persistedEntity(new User());
    const modifier = persistedEntity(new User());
    const revoker = persistedEntity(new User());
    const users = new Map([creator, modifier, revoker].map((u) => [u.id, u]));
    const getSystemAccount = vi.fn(() => Promise.resolve(account));
    const getUser = vi.fn((id: string) =>
      Promise.resolve(users.get(id) ?? null),
    );
    const resolver = new SystemApiKeyRelationResolver(
      { getSystemAccount } as unknown as SystemAccountService,
      { getUser } as unknown as UserService,
    );

    const entity = Object.assign(persistedEntity(new SystemApiKey()), {
      systemAccount: ref(SystemAccount, account),
      permissions: ["admin.user:read", "retired:grant"],
      createdByUser: ref(User, creator),
      lastModifiedByUser: ref(User, modifier),
      revokedByUser: ref(User, revoker),
    });

    const returnType = new GraphQLEnumType({
      name: "Permission",
      values: { READ: { value: "admin.user:read" } },
    });
    expect(resolver.permissions(entity, { returnType })).toEqual([
      "admin.user:read",
    ]);
    await expect(resolver.systemAccount(entity)).resolves.toBe(account);
    await expect(resolver.createdBy(entity)).resolves.toBe(creator);
    await expect(resolver.lastModifiedBy(entity)).resolves.toBe(modifier);
    await expect(resolver.revokedBy(entity)).resolves.toBe(revoker);
    expect(getSystemAccount).toHaveBeenCalledExactlyOnceWith(account.id);
    expect(getUser).toHaveBeenCalledTimes(3);

    const emptyKey = new SystemApiKey();
    await expect(resolver.createdBy(emptyKey)).resolves.toBeNull();
    await expect(resolver.lastModifiedBy(emptyKey)).resolves.toBeNull();
    await expect(resolver.revokedBy(emptyKey)).resolves.toBeNull();
  });
});
