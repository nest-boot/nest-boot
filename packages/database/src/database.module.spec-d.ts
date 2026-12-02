import type { DynamicModule } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { TestEntity } from "../test/entities/test.entity.js";
import { DatabaseModule } from "./database.module.js";
import type { DatabaseModuleFeatureAsyncOptions } from "./interfaces/database-module-feature-async-options.interface.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";

describe("DatabaseModule feature type contracts", () => {
  it("accepts object options with optional entities and discovery in forFeature", () => {
    expectTypeOf(
      DatabaseModule.forFeature({ entities: [TestEntity] }),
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
    >().toEqualTypeOf<Omit<DatabaseModuleFeatureOptions, "contextName">>();

    DatabaseModule.forFeatureAsync({
      // @ts-expect-error legacy entity array return value is no longer supported
      useFactory: () => [TestEntity],
    });
  });
});
