import type { DynamicModule } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { TestEntity } from "../test/entities/test.entity.js";
import { DatabaseModule } from "./database.module.js";
import { Repository } from "./decorators/repository.decorator.js";
import type { DatabaseModuleFeatureAsyncOptions } from "./interfaces/database-module-feature-async-options.interface.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";
import { EntityRepository } from "./repositories/entity.repository.js";
import type { IdOrEntity } from "./types/id-or-entity.type.js";

@Repository(TestEntity)
class TestEntityRepository extends EntityRepository<TestEntity> {}

describe("DatabaseModule feature type contracts", () => {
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

  it("accepts object options with optional entities, repositories, and discovery in forFeature", () => {
    expectTypeOf(
      DatabaseModule.forFeature({ entities: [TestEntity] }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      DatabaseModule.forFeature({ repositories: [TestEntityRepository] }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      DatabaseModule.forFeature({
        discovery: {
          afterDiscovered: () => undefined,
        },
      }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      DatabaseModule.forFeature({
        contextName: "reporting",
        entities: [TestEntity],
        discovery: {
          afterDiscovered: () => undefined,
        },
      }),
    ).toEqualTypeOf<DynamicModule>();

    // @ts-expect-error legacy entity array form is no longer supported
    DatabaseModule.forFeature([TestEntity]);
  });

  it("accepts feature option objects with optional entities in forFeatureAsync", () => {
    expectTypeOf(
      DatabaseModule.forFeatureAsync({
        useFactory: () => ({ entities: [TestEntity] }),
      }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      DatabaseModule.forFeatureAsync({
        repositories: [TestEntityRepository],
        useFactory: () => ({}),
      }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      DatabaseModule.forFeatureAsync({
        useFactory: () => ({
          discovery: {
            afterDiscovered: () => undefined,
          },
        }),
      }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      DatabaseModule.forFeatureAsync({
        contextName: "reporting",
        useFactory: () =>
          Promise.resolve({
            entities: [TestEntity],
            discovery: {
              afterDiscovered: () => Promise.resolve(),
            },
          }),
      }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf<
      Awaited<ReturnType<DatabaseModuleFeatureAsyncOptions["useFactory"]>>
    >().toEqualTypeOf<
      Omit<DatabaseModuleFeatureOptions, "contextName" | "repositories"> & {
        repositories?: never;
      }
    >();

    DatabaseModule.forFeatureAsync({
      // @ts-expect-error repositories must be declared statically on forFeatureAsync
      useFactory: () => ({ repositories: [TestEntityRepository] }),
    });

    DatabaseModule.forFeatureAsync({
      useFactory: () => ({
        entities: [TestEntity],
        // @ts-expect-error repositories is forbidden even when combined with valid fields
        repositories: [TestEntityRepository],
      }),
    });

    DatabaseModule.forFeatureAsync({
      // @ts-expect-error legacy entity array return value is no longer supported
      useFactory: () => [TestEntity],
    });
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
