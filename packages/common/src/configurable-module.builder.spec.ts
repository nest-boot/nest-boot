import { type DynamicModule, Global, Module } from "@nestjs/common";

import { ConfigurableModuleBuilder } from "./configurable-module.builder.js";

describe("ConfigurableModuleBuilder", () => {
  it("rejects alwaysTransient options on singleton configurable modules", () => {
    expect(
      () =>
        new ConfigurableModuleBuilder({
          alwaysTransient: true,
        } as never),
    ).toThrow("alwaysTransient is not supported");
  });

  it("names options modules after the registering class for sync and async registration", () => {
    const { ConfigurableModuleClass } = new ConfigurableModuleBuilder()
      .setClassMethodName("forRoot")
      .build({});

    class LoggerModule extends ConfigurableModuleClass {}
    class Redis extends ConfigurableModuleClass {}

    const sync = LoggerModule.forRoot().imports?.[0] as DynamicModule;
    const redis = Redis.forRoot().imports?.[0] as DynamicModule;
    const asyncHost = LoggerModule.forRootAsync({
      useFactory: () => ({}),
    }).imports?.[0] as DynamicModule;

    expect(sync.module.name).toBe("LoggerOptionsModule");
    expect(redis.module.name).toBe("RedisOptionsModule");
    expect(asyncHost.module).toBe(sync.module);
  });

  it("supports custom factory method names, extras, transforms, and both global and scoped modules", () => {
    const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
      new ConfigurableModuleBuilder<{ url: string }>({
        moduleName: "Custom",
      })
        .setClassMethodName("forRoot")
        .setFactoryMethodName("createCustomOptions")
        .setExtras<{ tag?: string }>(
          { tag: undefined },
          (definition, { tag = "default" }) => ({
            ...definition,
            providers: [
              ...(definition.providers ?? []),
              { provide: "EXTRA_TAG", useValue: tag },
            ],
          }),
        )
        .build();

    @Module({})
    class ScopedCustomModule extends ConfigurableModuleClass {}

    @Global()
    @Module({})
    class GlobalCustomModule extends ConfigurableModuleClass {}

    expect(MODULE_OPTIONS_TOKEN).toBe("CUSTOM_MODULE_OPTIONS");

    const scopedSync = ScopedCustomModule.forRoot({
      url: "http://example",
      tag: "v1",
    });
    expect(scopedSync.module).toBe(ScopedCustomModule);
    expect(scopedSync.providers).toEqual([
      { provide: "EXTRA_TAG", useValue: "v1" },
    ]);
    const host = scopedSync.imports?.[0] as DynamicModule;
    expect(host.global).toBe(true);
    expect(host.exports).toEqual([MODULE_OPTIONS_TOKEN]);
    expect(host.providers).toEqual(
      expect.arrayContaining([
        { provide: MODULE_OPTIONS_TOKEN, useValue: { url: "http://example" } },
      ]),
    );

    const globalSync = GlobalCustomModule.forRoot({
      url: "http://global",
      tag: "v2",
    });
    expect(globalSync.module).toBe(GlobalCustomModule);
    expect(globalSync.imports).toBeUndefined();
    expect(globalSync.exports).toEqual([MODULE_OPTIONS_TOKEN]);
    expect(globalSync.providers).toEqual(
      expect.arrayContaining([
        { provide: MODULE_OPTIONS_TOKEN, useValue: { url: "http://global" } },
        { provide: "EXTRA_TAG", useValue: "v2" },
      ]),
    );

    class OptionsFactory {
      createCustomOptions() {
        return { url: "http://factory" };
      }
    }

    const asyncDef = GlobalCustomModule.forRootAsync({
      tag: undefined,
      useClass: OptionsFactory,
    });
    expect(asyncDef.providers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          provide: MODULE_OPTIONS_TOKEN,
          inject: [OptionsFactory],
        }),
        { provide: "EXTRA_TAG", useValue: "default" },
      ]),
    );
  });
});
