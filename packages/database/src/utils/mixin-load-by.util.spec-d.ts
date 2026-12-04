import type {
  Collection,
  FindOneOrFailOptions,
  Hidden,
  Loaded,
  Opt,
  Ref,
} from "@mikro-orm/core";
import { expectTypeOf } from "vitest";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "../repositories/entity.repository.js";
import { mixinLoadBy } from "./mixin-load-by.util.js";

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

abstract class SingleRepo extends mixinLoadBy(
  EntityRepository<User>,
  "email",
) {}

abstract class ChainedRepo extends mixinLoadBy(
  mixinLoadBy(mixinLoadBy(EntityRepository<User>, "email"), "username"),
  "code",
) {}

abstract class HashRepo extends mixinLoadBy(
  EntityRepository<User>,
  "apiKeyHash",
) {}

describe("mixinLoadBy type contracts", () => {
  it("adds typed loadBy{Property} and loadBy{Property}OrFail methods while supporting nested chaining", () => {
    expectTypeOf<SingleRepo["loadByEmail"]>().toEqualTypeOf<
      (value: string) => Promise<Loaded<User> | null>
    >();
    expectTypeOf<SingleRepo["loadByEmailOrFail"]>().toEqualTypeOf<
      (
        value: string,
        options?: Pick<FindOneOrFailOptions<User>, "failHandler">,
      ) => Promise<Loaded<User>>
    >();

    expectTypeOf<ChainedRepo["loadByEmail"]>().toEqualTypeOf<
      (value: string) => Promise<Loaded<User> | null>
    >();
    expectTypeOf<ChainedRepo["loadByUsername"]>().toEqualTypeOf<
      (value: string) => Promise<Loaded<User> | null>
    >();
    expectTypeOf<ChainedRepo["loadByUsernameOrFail"]>().toEqualTypeOf<
      (
        value: string,
        options?: Pick<FindOneOrFailOptions<User>, "failHandler">,
      ) => Promise<Loaded<User>>
    >();
    expectTypeOf<ChainedRepo["loadByCode"]>().toEqualTypeOf<
      (value: Opt<string>) => Promise<Loaded<User> | null>
    >();
    expectTypeOf<ChainedRepo["loadByCode"]>().toBeCallableWith("C-1");

    expectTypeOf<HashRepo["loadByApiKeyHash"]>().toEqualTypeOf<
      (value: Hidden<string>) => Promise<Loaded<User> | null>
    >();
    expectTypeOf<HashRepo["loadByApiKeyHash"]>().toBeCallableWith("hash");

    expectTypeOf<ChainedRepo["load"]>().toEqualTypeOf<
      EntityRepository<User>["load"]
    >();
  });

  it("rejects id, non-scalar properties, methods, and null arguments on nullable columns", () => {
    // @ts-expect-error use EntityRepository.load instead of mixinLoadBy for id
    mixinLoadBy(EntityRepository<User>, "id");
    // @ts-expect-error relations are not scalar loadable properties
    mixinLoadBy(EntityRepository<User>, "tenant");
    // @ts-expect-error collections are not scalar loadable properties
    mixinLoadBy(EntityRepository<User>, "tenants");
    // @ts-expect-error object properties are not scalar loadable properties
    mixinLoadBy(EntityRepository<User>, "profile");
    // @ts-expect-error methods are not loadable properties
    mixinLoadBy(EntityRepository<User>, "greet");

    const check = (repo: ChainedRepo) => {
      // @ts-expect-error null is not accepted for nullable username lookups
      return repo.loadByUsername(null);
    };
    expectTypeOf(check).returns.toEqualTypeOf<Promise<Loaded<User> | null>>();
  });
});
