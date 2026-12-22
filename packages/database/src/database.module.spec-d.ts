import { Migration } from "@mikro-orm/migrations";
import type { DynamicModule } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { TestEntity } from "../test/entities/test.entity.js";
import { DatabaseModule } from "./database.module.js";
import { Repository } from "./decorators/repository.decorator.js";
import type { PrimaryKeyType } from "./index.js";
import { EntityRepository } from "./repositories/entity.repository.js";
import type { IdOrEntity } from "./types/id-or-entity.type.js";

expectTypeOf<PrimaryKeyType>().toEqualTypeOf<"uuid" | "bigint">();

@Repository(TestEntity)
class TestEntityRepository extends EntityRepository<TestEntity> {}

describe("DatabaseModule feature type contracts", () => {
  it("accepts only a boolean debug flag for sync and async registration", () => {
    DatabaseModule.forRoot({ debug: true });
    DatabaseModule.forRootAsync({ useFactory: () => ({ debug: false }) });
    DatabaseModule.forRoot({
      // @ts-expect-error DatabaseModule owns the query logging policy
      debug: ["query"],
    });
    DatabaseModule.forRootAsync({
      // @ts-expect-error the async factory also accepts only a boolean
      useFactory: () => ({ debug: ["query"] }),
    });
  });

  it("disallows subscribers in DatabaseModule.forRoot and forRootAsync options", () => {
    DatabaseModule.forRoot({
      entities: [],
      // @ts-expect-error subscribers must be registered as @Injectable() providers via em.getEventManager().registerSubscriber(this)
      subscribers: [],
    });

    DatabaseModule.forRootAsync({
      // @ts-expect-error subscribers is forbidden in forRootAsync even alongside valid options
      useFactory: () => ({
        entities: [],
        subscribers: [],
      }),
    });
  });

  it("registers concrete MikroORM migrations through features only", () => {
    class TestMigration extends Migration {
      override up(): void {
        this.addSql("select 1");
      }
    }
    DatabaseModule.forFeature({ migrations: [TestMigration] });
    DatabaseModule.forFeature({
      // @ts-expect-error migrations must extend MikroORM Migration
      migrations: [TestEntity],
    });
    DatabaseModule.forRoot({
      // @ts-expect-error register migration classes through forFeature
      migrations: { migrationsList: [TestMigration] },
    });
  });

  it("supports entities and discovery hooks in sync and async registrations", () => {
    const entities = [TestEntity];
    const discovery = { afterDiscovered: () => undefined };
    expectTypeOf(
      DatabaseModule.forFeature({ entities }),
    ).toEqualTypeOf<DynamicModule>();
    expectTypeOf(
      DatabaseModule.forFeature({ discovery }),
    ).toEqualTypeOf<DynamicModule>();
    expectTypeOf(
      DatabaseModule.forFeatureAsync({
        contextName: "reporting",
        useFactory: () => Promise.resolve({ entities, discovery }),
      }),
    ).toEqualTypeOf<DynamicModule>();
  });

  it("requires BaseEntity subclasses for EntityRepository, @Repository, and IdOrEntity", () => {
    class PlainEntity {
      id!: string;
    }

    // @ts-expect-error EntityRepository requires a BaseEntity subclass
    type InvalidRepo = EntityRepository<PlainEntity>;
    // @ts-expect-error IdOrEntity requires a BaseEntity subclass
    type InvalidIdOrEntity = IdOrEntity<PlainEntity>;
    // @ts-expect-error @Repository requires a BaseEntity subclass
    Repository(PlainEntity);

    expectTypeOf<InvalidRepo | undefined>().not.toBeNever();
    expectTypeOf<InvalidIdOrEntity | undefined>().not.toBeNever();
    expectTypeOf<IdOrEntity<TestEntity>>().toEqualTypeOf<string | TestEntity>();
    expectTypeOf<TestEntityRepository["load"]>()
      .parameter(0)
      .toEqualTypeOf<IdOrEntity<TestEntity>>();
    expectTypeOf<TestEntityRepository["loadOrFail"]>()
      .parameter(0)
      .toEqualTypeOf<IdOrEntity<TestEntity>>();
  });
});
