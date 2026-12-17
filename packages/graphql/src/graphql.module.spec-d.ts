import { expectTypeOf } from "vitest";

import type { GraphQLModuleOptions } from "./index.js";

it("accepts code-first schema output and Apollo configuration", () => {
  expectTypeOf<GraphQLModuleOptions["autoSchemaFile"]>().toEqualTypeOf<
    string | true | undefined
  >();
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("transformSchema");
  expectTypeOf<GraphQLModuleOptions["fieldResolverEnhancers"]>().toEqualTypeOf<
    ("guards" | "interceptors")[] | undefined
  >();
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("plugins");
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("debug");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("include");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("subscriptions");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("typeDefs");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("schema");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("resolvers");
});
