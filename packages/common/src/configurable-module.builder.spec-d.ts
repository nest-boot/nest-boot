import type { DynamicModule } from "@nestjs/common";
import { expectTypeOf } from "vitest";

import { ConfigurableModuleBuilder } from "./configurable-module.builder.js";

it("allows omitted synchronous options only when the builder supplies defaults", () => {
  const { ConfigurableModuleClass: OptionalModule } =
    new ConfigurableModuleBuilder<{ prefix?: string }>()
      .setClassMethodName("forRoot")
      .build({});
  expectTypeOf(OptionalModule.forRoot()).toEqualTypeOf<DynamicModule>();
  OptionalModule.forRoot({ prefix: "app" });
  // @ts-expect-error Async registration still requires options.
  OptionalModule.forRootAsync();

  // @ts-expect-error Overrides must continue to accept omitted options.
  class InvalidOverride extends OptionalModule {
    static override forRoot(options: { prefix?: string }): DynamicModule {
      return super.forRoot(options);
    }
  }
  expectTypeOf(InvalidOverride.forRoot).toBeFunction();

  const builder = new ConfigurableModuleBuilder<{ endpoint: string }>();
  // @ts-expect-error Defaults must include the required endpoint.
  builder.build({});
  const { ConfigurableModuleClass: RequiredModule } = builder.build();
  RequiredModule.register({ endpoint: "localhost" });
  // @ts-expect-error The required endpoint cannot be omitted.
  RequiredModule.register();
});
