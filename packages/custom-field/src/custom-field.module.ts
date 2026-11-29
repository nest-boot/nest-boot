import { DatabaseModule } from "@nest-boot/database";
import { type DynamicModule, Module } from "@nestjs/common";

import {
  CUSTOM_FIELD_ENTITIES,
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
export class CustomFieldModule {
  static register(
    entities: Record<string, CustomFieldRegistration>,
  ): DynamicModule {
    return {
      module: CustomFieldModule,
      global: true,
      imports: [
        DatabaseModule.forFeature([
          CustomFieldDefinition,
          CustomFieldReference,
          CustomFieldDeletion,
        ]),
      ],
      providers: [
        {
          provide: CUSTOM_FIELD_ENTITIES,
          useValue: new Map(Object.entries(entities)),
        },
        CustomFieldResolver,
        CustomFieldOwnerResolver,
        CustomFieldService,
        ...Object.values(entities).map(({ entity }) =>
          createCustomFieldResolver(entity),
        ),
      ],
      exports: [CustomFieldService],
    };
  }
}
