import { type DynamicModule, Module } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { ConditionalModule } from "./conditional.module.js";

@Module({})
class SampleModule {}

class SampleConfig {
  readonly enabled = true;
}

describe("ConditionalModule type contracts", () => {
  it("accepts sync and async deferred module loaders with typed factory parameters", () => {
    expectTypeOf(
      ConditionalModule.registerWhen(() => SampleModule, {
        useFactory: () => true,
      }),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      ConditionalModule.registerWhen(
        async () => ({
          module: SampleModule,
        }),
        {
          imports: [SampleModule],
          inject: [SampleConfig],
          useFactory: (config: SampleConfig) => Promise.resolve(config.enabled),
        },
      ),
    ).toEqualTypeOf<DynamicModule>();

    expectTypeOf(
      ConditionalModule.registerWhen<[SampleConfig]>(() => SampleModule, {
        inject: [SampleConfig],
        useFactory: (config) => {
          expectTypeOf(config).toEqualTypeOf<SampleConfig>();
          return config.enabled;
        },
      }),
    ).toEqualTypeOf<DynamicModule>();

    // @ts-expect-error direct module class without a deferred loader thunk is rejected
    ConditionalModule.registerWhen(SampleModule, {
      useFactory: () => true,
    });

    ConditionalModule.registerWhen(() => SampleModule, {
      // @ts-expect-error useFactory must return boolean or Promise<boolean>
      useFactory: () => "yes",
    });
  });
});
