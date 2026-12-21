import { ref } from "@mikro-orm/core";

import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { User } from "../../core/entities/user.entity.js";
import { UserApiKeyEntity } from "../entities/user-api-key.entity.js";
import { UserApiKey } from "./user-api-key.object.js";

describe("UserApiKey", () => {
  it("exposes its concrete identity relation", () => {
    const owner = persistedEntity(new User());
    const key = Object.assign(
      new UserApiKey(persistedEntity(new UserApiKeyEntity())),
      {
        user: ref(User, owner),
      },
    );
    expect(key.ownerType).toBe("user");
    expect(key.user?.id).toBe(owner.id);
    expect(key.id).toEqual(expect.any(String));
    expect(key.revokedAt).toBeNull();
    expect(key.permissions).toEqual([]);
    expect(key.updatedAt).toBeInstanceOf(Date);
  });
});
