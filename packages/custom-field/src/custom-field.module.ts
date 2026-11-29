import { DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import {
  collectCustomFieldEntities,
  CUSTOM_FIELD_ENTITIES,
  CUSTOM_FIELD_FEATURE_ENTITIES,
  type CustomFieldRegistration,
} from "./custom-field.registry.js";
import {
  createCustomFieldResolver,
  CustomFieldOwnerResolver,
  CustomFieldResolver,
} from "./custom-field.resolver.js";
import { CustomFieldService } from "./custom-field.service.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";
import { CustomFieldDeletion } from "./entities/custom-field-deletion.entity.js";
import { CustomFieldReference } from "./entities/custom-field-reference.entity.js";

@Module({})
class CustomFieldFeatureModule {}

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
      provide: CUSTOM_FIELD_ENTITIES,
      inject: [DiscoveryService],
      useFactory: collectCustomFieldEntities,
    },
    CustomFieldResolver,
    CustomFieldOwnerResolver,
    CustomFieldService,
  ],
  exports: [CustomFieldService],
})
export class CustomFieldModule {
  /**
   * Enables custom fields with the same defaults as a static module import.
   * @returns The root custom field module.
   */
  static forRoot(): DynamicModule {
    return { module: CustomFieldModule };
  }

  /**
   * Registers the custom field owners provided by a domain module.
   * @param entities - Resource keys, entity classes and optional update hooks.
   * @returns A feature module with field resolvers for these entities.
   */
  static forFeature(
    entities: Record<string, CustomFieldRegistration>,
  ): DynamicModule {
    return {
      module: CustomFieldFeatureModule,
      providers: [
        { provide: CUSTOM_FIELD_FEATURE_ENTITIES, useValue: entities },
        ...Object.values(entities).map(({ entity }) =>
          createCustomFieldResolver(entity),
        ),
      ],
    };
  }
}
