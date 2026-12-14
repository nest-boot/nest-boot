import { expectTypeOf } from "vitest";

import { ConfigService } from "./config.service.js";

describe("ConfigService environment value types", () => {
  it("preserves the string result for typed lookups and numeric defaults", () => {
    expectTypeOf(ConfigService.get("PORT")).toEqualTypeOf<string | undefined>();
    expectTypeOf(ConfigService.get<number>("PORT")).toEqualTypeOf<
      string | number | undefined
    >();
    expectTypeOf(
      ConfigService.instance.get<number>("PORT", 3000),
    ).toEqualTypeOf<string | number>();
  });
});
