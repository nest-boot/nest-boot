import { ref } from "@mikro-orm/core";
import { GraphQLEnumType } from "graphql";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import { User } from "../../core/entities/user.entity.js";
import type { UserService } from "../../core/services/user.service.js";
import { UserApiKey } from "../entities/user-api-key.entity.js";
import { UserApiKeyRelationResolver } from "./user-api-key-relation.resolver.js";

describe("UserApiKeyRelationResolver", () => {
  beforeEach(() => {
    mockAuthorization();
  });

  it("filters supported permissions and resolves owner and audit user relations", async () => {
    const owner = persistedEntity(new User());
    const creator = persistedEntity(new User());
    const modifier = persistedEntity(new User());
    const revoker = persistedEntity(new User());
    const users = new Map(
      [owner, creator, modifier, revoker].map((u) => [u.id, u]),
    );
    const getUser = vi.fn((id: string) =>
      Promise.resolve(users.get(id) ?? null),
    );
    const resolver = new UserApiKeyRelationResolver({
      getUser,
    } as unknown as UserService);

    const entity = Object.assign(persistedEntity(new UserApiKey()), {
      user: ref(User, owner),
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
    await expect(resolver.user(entity)).resolves.toBe(owner);
    await expect(resolver.createdBy(entity)).resolves.toBe(creator);
    await expect(resolver.lastModifiedBy(entity)).resolves.toBe(modifier);
    await expect(resolver.revokedBy(entity)).resolves.toBe(revoker);
    expect(getUser).toHaveBeenCalledTimes(4);

    const emptyKey = new UserApiKey();
    await expect(resolver.createdBy(emptyKey)).resolves.toBeNull();
    await expect(resolver.lastModifiedBy(emptyKey)).resolves.toBeNull();
    await expect(resolver.revokedBy(emptyKey)).resolves.toBeNull();
  });
});
