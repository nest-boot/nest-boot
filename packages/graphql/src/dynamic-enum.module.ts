import { Module } from "@nestjs/common";

import { DynamicEnumRegistry } from "./dynamic-enum-registry.js";

/** Shares enum definitions without starting a GraphQL server in non-HTTP applications. */
@Module({
  providers: [DynamicEnumRegistry],
  exports: [DynamicEnumRegistry],
})
export class DynamicEnumModule {}
