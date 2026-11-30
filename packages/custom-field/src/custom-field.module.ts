import { DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import {
  ConfigurableModuleClass,
  CUSTOM_FIELD_FEATURE_OWNERS,
  CUSTOM_FIELD_OWNERS,
  OPTIONS_TYPE,
} from "./custom-field.module-definition.js";
import { CustomFieldFeatureModule } from "./custom-field-feature.module.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";
import { CustomFieldDeletion } from "./entities/custom-field-deletion.entity.js";
import { CustomFieldReference } from "./entities/custom-field-reference.entity.js";
import { CustomFieldOwnerResolver } from "./resolvers/custom-field-owner.resolver.js";
import { CustomFieldRootResolver } from "./resolvers/custom-field-root.resolver.js";
import { CustomFieldRetentionScheduler } from "./schedulers/custom-field-retention.scheduler.js";
import { CustomFieldService } from "./services/custom-field.service.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { collectCustomFieldOwners } from "./utils/collect-custom-field-owners.util.js";
import { createCustomFieldResolver } from "./utils/create-custom-field-resolver.util.js";
import { createCustomFieldRootResolver } from "./utils/create-custom-field-root-resolver.util.js";

@Global()
@Module({
  imports: [
    DiscoveryModule,
    DatabaseModule.forFeature([
      CustomFieldDefinition,
      CustomFieldReference,
      CustomFieldDeletion,
    ]),
  ],
  providers: [
    {
      provide: CUSTOM_FIELD_OWNERS,
      inject: [DiscoveryService],
      useFactory: collectCustomFieldOwners,
    },
    {
      provide: CustomFieldRootResolver,
      inject: [CUSTOM_FIELD_OWNERS, CustomFieldService],
      useFactory: createCustomFieldRootResolver,
    },
    CustomFieldOwnerResolver,
    CustomFieldRetentionScheduler,
    CustomFieldService,
  ],
  exports: [CustomFieldService],
})
export class CustomFieldModule extends ConfigurableModuleClass {
  /**
   * Enables custom fields with the same defaults as a static module import.
   * @param options - Root module options.
   * @returns The root custom field module.
   */
  static override forRoot(options: typeof OPTIONS_TYPE = {}): DynamicModule {
    return super.forRoot(options);
  }

  /**
   * Registers the custom field owners provided by a domain module.
   * @param owners - Entity classes that own custom fields.
   * @returns A feature module with field resolvers for these entities.
   */
  static forFeature(owners: readonly CustomFieldOwnerClass[]): DynamicModule {
    return {
      module: CustomFieldFeatureModule,
      providers: [
        { provide: CUSTOM_FIELD_FEATURE_OWNERS, useValue: owners },
        ...owners.map(createCustomFieldResolver),
      ],
    };
  }
}
