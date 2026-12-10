import { Module } from "@nestjs/common";

import { CustomFieldCoreModule } from "./custom-field-core.module.js";
import { CustomFieldRootResolver } from "./resolvers/custom-field-root.resolver.js";

/**
 * Singleton module mounting {@link CustomFieldRootResolver} once when at least
 * one owner is registered via `CustomFieldModule.forFeature(...)`.
 */
@Module({
  imports: [CustomFieldCoreModule],
  providers: [CustomFieldRootResolver],
  exports: [CustomFieldRootResolver],
})
export class CustomFieldRootResolverModule {}
