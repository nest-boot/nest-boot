import { expectTypeOf } from "vitest";

import type { GraphQLModuleOptions } from "./graphql-module-options.type.js";

it("exposes application schema options", () => {
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("sortSchema");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty(
    "transformAutoSchemaFile",
  );
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("autoSchemaFile");
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("transformSchema");
});
