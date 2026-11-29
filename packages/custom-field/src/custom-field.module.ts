import { DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import {
  collectCustomFieldOwners,
  CUSTOM_FIELD_FEATURE_OWNERS,
  CUSTOM_FIELD_OWNERS,
  type CustomFieldFeatureOwner,
} from "./custom-field.registry.js";
import {
  createCustomFieldResolver,
  createCustomFieldRootResolver,
  CustomFieldOwnerResolver,
  CustomFieldRootResolver,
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
   * @param owners - Entity classes or registrations with an update hook.
   * @returns A feature module with field resolvers for these entities.
   */
  static forFeature(owners: readonly CustomFieldFeatureOwner[]): DynamicModule {
    const entities = owners.map((owner) =>
      typeof owner === "function" ? { entity: owner } : owner,
    );
    return {
      module: CustomFieldFeatureModule,
      providers: [
        { provide: CUSTOM_FIELD_FEATURE_OWNERS, useValue: entities },
        ...entities.map(({ entity }) => createCustomFieldResolver(entity)),
      ],
    };
  }
}
