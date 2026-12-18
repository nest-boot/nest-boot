import { expectTypeOf } from "vitest";

import { ConfigService } from "./config.service.js";

describe("ConfigService environment value types", () => {
  it("exposes boolean flags on both access paths", () => {
    for (const config of [ConfigService, ConfigService.instance]) {
      expectTypeOf(config.isProduction).toEqualTypeOf<boolean>();
      expectTypeOf(config.isDevelopment).toEqualTypeOf<boolean>();
      expectTypeOf(config.isTesting).toEqualTypeOf<boolean>();
      expectTypeOf(config.isDebug).toEqualTypeOf<boolean>();
    }
  });

  it("narrows typed reads with a fallback or OrThrow", () => {
    for (const config of [ConfigService, ConfigService.instance]) {
      expectTypeOf(config.getNumber("PORT")).toEqualTypeOf<
        number | undefined
      >();
      expectTypeOf(config.getNumber("PORT", 3000)).toEqualTypeOf<number>();
      expectTypeOf(config.getNumberOrThrow("PORT")).toEqualTypeOf<number>();
      expectTypeOf(config.getBoolean("FLAG")).toEqualTypeOf<
        boolean | undefined
      >();
      expectTypeOf(config.getBoolean("FLAG", false)).toEqualTypeOf<boolean>();
      expectTypeOf(config.getBooleanOrThrow("FLAG")).toEqualTypeOf<boolean>();
      // @ts-expect-error Numeric settings require numeric defaults.
      config.getNumber("PORT", "3000");
      // @ts-expect-error Boolean settings require boolean defaults.
      config.getBooleanOrThrow("FLAG", 0);
    }
  });

  it("reads strings and accepts only string fallbacks", () => {
    expectTypeOf(ConfigService.get("PORT")).toEqualTypeOf<string | undefined>();
    expectTypeOf(ConfigService.getOrThrow("PORT")).toEqualTypeOf<string>();
    expectTypeOf(
      ConfigService.instance.get("PORT", "3000"),
    ).toEqualTypeOf<string>();
    // @ts-expect-error Default values must be strings.
    ConfigService.get("PORT", 3000);
    // @ts-expect-error Required reads also accept only string defaults.
    ConfigService.instance.getOrThrow("ENABLED", false);
    // @ts-expect-error A type argument cannot convert an environment string.
    ConfigService.get<number>("PORT");
    // @ts-expect-error Required reads also return an environment string.
    ConfigService.instance.getOrThrow<number>("PORT");
  });
});
