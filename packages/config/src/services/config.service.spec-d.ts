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
