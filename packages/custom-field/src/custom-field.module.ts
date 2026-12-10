import { type DynamicModule, Module } from "@nestjs/common";

import { CUSTOM_FIELD_FEATURE_OWNERS } from "./custom-field.constants.js";
import { ConfigurableModuleClass } from "./custom-field.module-definition.js";
import { CustomFieldCoreModule } from "./custom-field-core.module.js";
import { CustomFieldRootResolverModule } from "./custom-field-root-resolver.module.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { createCustomFieldResolver } from "./utils/create-custom-field-resolver.util.js";

/**
 * Registers workspace custom field persistence, services, and GraphQL resolvers.
 * Call `CustomFieldModule.forFeature([Owner])` in each domain module whose entity
 * supports custom fields. Service-only consumers can import `CustomFieldModule` directly.
 */
@Module({
  imports: [CustomFieldCoreModule],
  exports: [CustomFieldCoreModule],
})
export class CustomFieldModule extends ConfigurableModuleClass {
  /**
   * Registers the custom field owners of a domain and exports `CustomFieldService`.
   * @param owners - Entity classes that own custom fields.
   * @returns Feature module registering owner field resolvers and (when non-empty) the root definition resolver.
   */
  static forFeature(owners: readonly CustomFieldOwnerClass[]): DynamicModule {
    return {
      module: CustomFieldModule,
      imports: owners.length > 0 ? [CustomFieldRootResolverModule] : [],
      providers: [
        { provide: CUSTOM_FIELD_FEATURE_OWNERS, useValue: owners },
        ...owners.map(createCustomFieldResolver),
      ],
    };
  }
}
