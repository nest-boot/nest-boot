import { expectTypeOf } from "vitest";

import type { GraphQLModuleOptions } from "./graphql-module-options.type.js";

it("accepts code-first schema output and Apollo configuration", () => {
  expectTypeOf<GraphQLModuleOptions["autoSchemaFile"]>().toEqualTypeOf<
    string | true | undefined
  >();
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("transformSchema");
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("plugins");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("driver");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("typeDefs");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("schema");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("resolvers");
});
