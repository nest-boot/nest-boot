import { GraphQLModule } from "@nest-boot/graphql";
import { type DynamicModule, Module } from "@nestjs/common";

import {
  CUSTOM_FIELD_FEATURE_OWNERS,
  CUSTOM_FIELD_OWNERS,
} from "./custom-field.constants.js";
import { ConfigurableModuleClass } from "./custom-field.module-definition.js";
import { CustomFieldCoreModule } from "./custom-field-core.module.js";
import { customFieldTypeEnum } from "./enums/custom-field-type.enum.js";
import { CustomFieldOwnerResolver } from "./resolvers/custom-field-owner.resolver.js";
import { CustomFieldRootResolver } from "./resolvers/custom-field-root.resolver.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { customFieldOwnerEnum } from "./utils/custom-field-owner-enum.util.js";

/**
 * Registers workspace custom field persistence, services, and GraphQL resolvers.
 * Call `CustomFieldModule.forFeature([Owner])` in each domain module whose entity
 * supports custom fields. Service-only consumers can import `CustomFieldModule` directly.
 */
@Module({
  imports: [
    CustomFieldCoreModule,
    GraphQLModule.forFeatureAsync({
      imports: [CustomFieldCoreModule],
      inject: [CUSTOM_FIELD_OWNERS],
      useFactory: (owners: ReadonlyMap<string, CustomFieldOwnerClass>) => ({
        enums: [customFieldTypeEnum, customFieldOwnerEnum(owners)],
      }),
    }),
  ],
  providers: [CustomFieldOwnerResolver, CustomFieldRootResolver],
  exports: [CustomFieldCoreModule],
})
export class CustomFieldModule extends ConfigurableModuleClass {
  /**
   * Registers the custom field owners of a domain and exports `CustomFieldService`.
   * @param owners - Entity classes that own custom fields.
   * @returns A module contributing owners and re-exporting the shared custom field module.
   */
  static forFeature(owners: readonly CustomFieldOwnerClass[]): DynamicModule {
    // Keep separate registrations visible to duplicate-owner checks under Nest's deep-hash algorithm.
    @Module({})
    class CustomFieldFeatureModule {}

    return {
      module: CustomFieldFeatureModule,
      imports: [CustomFieldModule],
      providers: [{ provide: CUSTOM_FIELD_FEATURE_OWNERS, useValue: owners }],
      exports: [CustomFieldModule],
    };
  }
}
