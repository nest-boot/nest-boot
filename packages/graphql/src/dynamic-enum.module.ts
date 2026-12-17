import { Module } from "@nestjs/common";

import { GRAPHQL_FEATURE } from "#engine/graphql/graphql-feature.module.js";

import { DynamicEnumRegistry } from "./dynamic-enum-registry.js";

/** Shares enum definitions without starting a GraphQL server in non-HTTP applications. */
@Module({
  providers: [
    DynamicEnumRegistry,
    { provide: GRAPHQL_FEATURE, useExisting: DynamicEnumRegistry },
  ],
  exports: [DynamicEnumRegistry],
})
export class DynamicEnumModule {}
