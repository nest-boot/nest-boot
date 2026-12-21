import { ref } from "@mikro-orm/core";
import { GraphQLEnumType } from "graphql";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import type { SystemAccountService } from "../../admin/services/system-account.service.js";
import { User } from "../../core/entities/user.entity.js";
import type { UserService } from "../../core/services/user.service.js";
import { SystemApiKey } from "../dtos/system-api-key.object.js";
import { SystemAccount } from "../entities/system-account.entity.js";
import { SystemApiKeyEntity } from "../entities/system-api-key.entity.js";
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

    const entity = Object.assign(persistedEntity(new SystemApiKeyEntity()), {
      systemAccount: ref(SystemAccount, account),
      permissions: ["user:read", "retired:grant"],
      createdByUser: ref(User, creator),
      lastModifiedByUser: ref(User, modifier),
      revokedByUser: ref(User, revoker),
    });
    const view = new SystemApiKey(entity);

    const returnType = new GraphQLEnumType({
      name: "SystemApiKeyPermission",
      values: { READ: { value: "user:read" } },
    });
    expect(resolver.permissions(view, { returnType })).toEqual(["user:read"]);
    await expect(resolver.systemAccount(view)).resolves.toBe(account);
    await expect(resolver.createdBy(view)).resolves.toBe(creator);
    await expect(resolver.lastModifiedBy(view)).resolves.toBe(modifier);
    await expect(resolver.revokedBy(view)).resolves.toBe(revoker);
    expect(getSystemAccount).toHaveBeenCalledExactlyOnceWith(account.id);
    expect(getUser).toHaveBeenCalledTimes(3);

    const emptyView = new SystemApiKey();
    await expect(resolver.createdBy(emptyView)).resolves.toBeNull();
    await expect(resolver.lastModifiedBy(emptyView)).resolves.toBeNull();
    await expect(resolver.revokedBy(emptyView)).resolves.toBeNull();
  });
});
