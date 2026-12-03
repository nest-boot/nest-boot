import { GLOBAL_MODULE_METADATA } from "@nestjs/common/constants.js";

import * as publicApi from "./index.js";

describe("@nest-boot/config public API", () => {
  it("exports ConfigModule, ConfigService, registerAs, and is non-global", () => {
    expect(publicApi.ConfigModule).toBeDefined();
    expect(publicApi.ConfigService).toBeDefined();
    expect(publicApi.registerAs).toBeDefined();
    expect(publicApi.getConfigToken).toBeDefined();
    expect("ConditionalModule" in publicApi).toBe(false);
    expect(
      Reflect.getMetadata(GLOBAL_MODULE_METADATA, publicApi.ConfigModule),
    ).toBeUndefined();
  });
});
