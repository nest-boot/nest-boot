import type { DynamicModule } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { ConfigurableModuleBuilder } from "./configurable-module.builder.js";

it("allows omitted synchronous options only if the options accept an empty object", () => {
  const { ConfigurableModuleClass: OptionalModule } =
    new ConfigurableModuleBuilder<{ baseDir?: string }>()
      .setClassMethodName("forRoot")
      .build();
  expectTypeOf(OptionalModule.forRoot()).toEqualTypeOf<DynamicModule>();
  OptionalModule.forRoot({ baseDir: "app" });
  // @ts-expect-error Async registration still requires options.
  OptionalModule.forRootAsync();

  const { ConfigurableModuleClass: RequiredModule } =
    new ConfigurableModuleBuilder<{ endpoint: string }>().build();
  RequiredModule.register({ endpoint: "localhost" });
  // @ts-expect-error The required endpoint cannot be omitted.
  RequiredModule.register();
});
