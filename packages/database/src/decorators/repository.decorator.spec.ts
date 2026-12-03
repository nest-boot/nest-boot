import { EntitySchema, t } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";

import { EntityRepository } from "../repositories/entity.repository.js";
import { getRepositoryEntity } from "../utils/get-repository-entity.util.js";
import { Repository } from "./repository.decorator.js";

describe("Repository decorator", () => {
  it("records the target entity without mutating global class entity metadata", () => {
    @Entity()
    class Account {
      @PrimaryKey({ type: t.integer })
      id!: number;
    }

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

  it("records the target entity without mutating shared EntitySchema metadata", () => {
    class Session {
      id!: number;
    }

    const sessionSchema = new EntitySchema({
      class: Session,
      properties: {
        id: { type: "integer", primary: true },
      },
    });

    @Repository(sessionSchema)
    class SessionRepository extends EntityRepository<Session> {}

    expect(getRepositoryEntity(SessionRepository)).toBe(sessionSchema);
    expect(sessionSchema.meta.repository).toBeUndefined();
  });
});
