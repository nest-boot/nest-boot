import { expectTypeOf } from "vitest";

import type {
  FieldOptions,
  GraphQLModuleOptions,
  ResolveFieldOptions,
} from "./index.js";

it("accepts code-first schema output and Apollo configuration", () => {
  expectTypeOf<GraphQLModuleOptions["autoSchemaFile"]>().toEqualTypeOf<
    string | true | undefined
  >();
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("transformSchema");
  expectTypeOf<GraphQLModuleOptions["fieldResolverEnhancers"]>().toEqualTypeOf<
    ("guards" | "interceptors" | "filters")[] | undefined
  >();
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("plugins");
  expectTypeOf<GraphQLModuleOptions>().toHaveProperty("debug");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty(
    "autoTransformHttpErrors",
  );
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty(
    "preserveHttpStatusForExecutionErrors",
  );
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("include");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("subscriptions");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("typeDefs");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("schema");
  expectTypeOf<GraphQLModuleOptions>().not.toHaveProperty("resolvers");
});

it("exposes resolver configuration without field middleware", () => {
  expectTypeOf<FieldOptions>().not.toHaveProperty("middleware");
  expectTypeOf<ResolveFieldOptions>().not.toHaveProperty("middleware");
  expectTypeOf<
    NonNullable<GraphQLModuleOptions["buildSchemaOptions"]>
  >().not.toHaveProperty("fieldMiddleware");
  expectTypeOf<typeof import("./index.js")>().not.toHaveProperty(
    "UseFieldMiddleware",
  );
});
