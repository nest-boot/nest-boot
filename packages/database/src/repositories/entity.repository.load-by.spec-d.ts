import type { Collection, Hidden, Loaded, Opt, Ref } from "@mikro-orm/core";
import { expectTypeOf } from "vitest";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "./entity.repository.js";

class Tenant extends BaseEntity {
  slug!: string;
}

class User extends BaseEntity {
  email!: string;
  username?: string | null;
  code!: Opt<string>;
  apiKeyHash!: Hidden<string>;
  verifiedAt?: Date | null;
  tenant!: Ref<Tenant>;
  tenants!: Collection<Tenant>;
  profile!: { bio: string };
  greet(): number {
    return 0;
  }
}

declare const repo: EntityRepository<User>;

describe("EntityRepository.loadBy type contracts", () => {
  it("accepts identity map options without exposing arbitrary find options", () => {
    void repo.load("uuid", { disableIdentityMap: true });
    void repo.loadBy("email", "a@example.com", { refresh: true });
    void repo.loadOrFail("uuid", {
      refresh: true,
      failHandler: () => new Error(),
    });
    void repo.loadByOrFail("id", "uuid", {
      refresh: true,
      disableIdentityMap: true,
    });
    // @ts-expect-error projections would change the return type
    void repo.load("uuid", { fields: ["id"] });
    // @ts-expect-error refresh must be a boolean
    void repo.loadBy("id", "uuid", { refresh: "true" });
  });

  it("infers the result and the non-null lookup value from the property", () => {
    expectTypeOf(repo.loadBy("email", "a@example.com")).toEqualTypeOf<
      Promise<Loaded<User> | null>
    >();
    expectTypeOf(repo.loadByOrFail("username", "alice")).toEqualTypeOf<
      Promise<Loaded<User>>
    >();
    void repo.loadBy("id", "uuid");
    void repo.loadBy("code", "C-1");
    void repo.loadBy("apiKeyHash", "hash");
    void repo.loadBy("verifiedAt", new Date());
    // @ts-expect-error unknown property
    void repo.loadBy("missing", "x");
    // @ts-expect-error use the declared property type
    void repo.loadBy("email", new Date());
    // @ts-expect-error a Date field cannot be looked up by a string
    void repo.loadByOrFail("verifiedAt", "2026-12-03");
    // @ts-expect-error nullable properties still require a lookup value
    void repo.loadBy("username", null);
    // @ts-expect-error relations are not scalar properties
    void repo.loadBy("tenant", "id");
    // @ts-expect-error collections are not scalar properties
    void repo.loadBy("tenants", "id");
    // @ts-expect-error object properties cannot be used for lookups
    void repo.loadBy("profile", { bio: "x" });
    // @ts-expect-error methods cannot be used for lookups
    void repo.loadBy("greet", "x");
  });
});
