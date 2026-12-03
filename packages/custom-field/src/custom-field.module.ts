import { type DynamicModule, Module } from "@nestjs/common";

import { CUSTOM_FIELD_FEATURE_OWNERS } from "./custom-field.constants.js";
import { ConfigurableModuleClass } from "./custom-field.module-definition.js";
import { CustomFieldCoreModule } from "./custom-field-core.module.js";
import { CustomFieldFeatureModule } from "./custom-field-feature.module.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { createCustomFieldResolver } from "./utils/create-custom-field-resolver.util.js";

@Module({
  imports: [CustomFieldCoreModule],
  exports: [CustomFieldCoreModule],
})
export class CustomFieldModule extends ConfigurableModuleClass {
  /**
   * Registers the custom field owners provided by a domain module.
   * @param owners - Entity classes that own custom fields.
   * @returns A feature module with field resolvers for these entities.
   */
  static forFeature(owners: readonly CustomFieldOwnerClass[]): DynamicModule {
    return {
      module: CustomFieldFeatureModule,
      imports: [CustomFieldModule],
      providers: [
        { provide: CUSTOM_FIELD_FEATURE_OWNERS, useValue: owners },
        ...owners.map(createCustomFieldResolver),
      ],
    };
  }
}
