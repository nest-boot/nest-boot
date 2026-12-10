import { GRAPHQL_SCHEMA_TRANSFORM } from "@nest-boot/graphql";
import { Module } from "@nestjs/common";

import { CUSTOM_FIELD_OWNERS } from "./custom-field.constants.js";
import { CustomFieldCoreModule } from "./custom-field-core.module.js";
import { CustomFieldOwnerResolver } from "./resolvers/custom-field-owner.resolver.js";
import { CustomFieldRootResolver } from "./resolvers/custom-field-root.resolver.js";
import { createCustomFieldOwnerEnumTransform } from "./utils/create-custom-field-owner-enum-transform.util.js";

/**
 * Singleton module mounting {@link CustomFieldRootResolver} once when at least
 * one owner is registered via `CustomFieldModule.forFeature(...)`.
 */
@Module({
  imports: [CustomFieldCoreModule],
  providers: [
    CustomFieldOwnerResolver,
    CustomFieldRootResolver,
    {
      provide: GRAPHQL_SCHEMA_TRANSFORM,
      inject: [CUSTOM_FIELD_OWNERS],
      useFactory: createCustomFieldOwnerEnumTransform,
    },
  ],
  exports: [CustomFieldRootResolver],
})
export class CustomFieldRootResolverModule {}
