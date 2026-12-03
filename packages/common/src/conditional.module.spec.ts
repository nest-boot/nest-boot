import { Module } from "@nestjs/common";
import { GLOBAL_MODULE_METADATA } from "@nestjs/common/constants.js";

import { ConditionalModule } from "./conditional.module.js";

describe("ConditionalModule", () => {
  it("creates isolated non-global host dynamic modules per registration", () => {
    @Module({})
    class SampleFeatureModule {}

    @Module({})
    class ConfigDependencyModule {}

    const TOKEN = Symbol("TOKEN");

    const first = ConditionalModule.registerWhen(() => SampleFeatureModule, {
      useFactory: () => true,
    });
    const second = ConditionalModule.registerWhen(() => SampleFeatureModule, {
      imports: [ConfigDependencyModule],
      inject: [TOKEN],
      useFactory: (flag: boolean) => flag,
    });

    expect(
      Reflect.getMetadata(GLOBAL_MODULE_METADATA, ConditionalModule),
    ).toBeUndefined();
    expect(first.module).not.toBe(ConditionalModule);
    expect(second.module).not.toBe(ConditionalModule);
    expect(first.module).not.toBe(second.module);
    expect(first.imports).toBeUndefined();
    expect(second.imports).toEqual([ConfigDependencyModule]);
    expect(first.providers).toHaveLength(2);
    expect(second.providers).toHaveLength(2);
  });
});
