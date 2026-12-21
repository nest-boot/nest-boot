import { ref } from "@mikro-orm/core";
import { GraphQLEnumType } from "graphql";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { mockAuthorization } from "../../../test/mock-authorization.js";
import { User } from "../../core/entities/user.entity.js";
import type { UserService } from "../../core/services/user.service.js";
import { UserApiKey } from "../dtos/user-api-key.object.js";
import { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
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

    const entity = Object.assign(persistedEntity(new UserApiKeyEntity()), {
      user: ref(User, owner),
      permissions: ["user:read", "retired:grant"],
      createdByUser: ref(User, creator),
      lastModifiedByUser: ref(User, modifier),
      revokedByUser: ref(User, revoker),
    });
    const view = new UserApiKey(entity);

    const returnType = new GraphQLEnumType({
      name: "UserApiKeyPermission",
      values: { READ: { value: "user:read" } },
    });
    expect(resolver.permissions(view, { returnType })).toEqual(["user:read"]);
    await expect(resolver.user(view)).resolves.toBe(owner);
    await expect(resolver.createdBy(view)).resolves.toBe(creator);
    await expect(resolver.lastModifiedBy(view)).resolves.toBe(modifier);
    await expect(resolver.revokedBy(view)).resolves.toBe(revoker);
    expect(getUser).toHaveBeenCalledTimes(4);

    const emptyView = new UserApiKey();
    await expect(resolver.createdBy(emptyView)).resolves.toBeNull();
    await expect(resolver.lastModifiedBy(emptyView)).resolves.toBeNull();
    await expect(resolver.revokedBy(emptyView)).resolves.toBeNull();
  });
});
