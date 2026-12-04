import { EntitySchema } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";

import { BaseEntity } from "../entities/base.entity.js";
import { EntityRepository } from "../repositories/entity.repository.js";
import { getRepositoryEntity } from "../utils/get-repository-entity.util.js";
import { Repository } from "./repository.decorator.js";

describe("Repository decorator", () => {
  it("records the target BaseEntity without mutating global class entity metadata", () => {
    @Entity()
    class Account extends BaseEntity {}

    @Repository(Account)
    class AccountRepository extends EntityRepository<Account> {}

    expect(getRepositoryEntity(AccountRepository)).toBe(Account);
    const metaSymbol = Symbol.for(
      "@mikro-orm/core/MetadataStorage.META_SYMBOL",
    );
    const meta = (
      Account as unknown as Record<
        symbol,
        { repository?: () => unknown } | undefined
      >
    )[metaSymbol];
    expect(meta?.repository).toBeUndefined();
  });

  it("rejects classes that do not extend BaseEntity and EntitySchema targets", () => {
    class PlainRecord {
      id!: string;
    }

    const schema = new EntitySchema({
      class: PlainRecord,
      properties: {
        id: { type: "uuid", primary: true },
      },
    });

    expect(() => Repository(PlainRecord as never)).toThrow(
      new TypeError(
        "Repository requires an entity class extending BaseEntity.",
      ),
    );
    expect(() => Repository(schema as never)).toThrow(
      new TypeError(
        "Repository requires an entity class extending BaseEntity.",
      ),
    );
  });
});
