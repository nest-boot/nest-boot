import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import {
  DynamicEnumModule,
  DynamicEnumRegistry,
  GraphQLModule,
} from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import { CUSTOM_FIELD_OWNERS } from "./custom-field.constants.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";
import { customFieldTypeEnum } from "./enums/custom-field-type.enum.js";
import { CustomFieldDefinitionRepository } from "./repositories/custom-field-definition.repository.js";
import { CustomFieldRetentionScheduler } from "./schedulers/custom-field-retention.scheduler.js";
import { CustomFieldService } from "./services/custom-field.service.js";
import { CustomFieldRetentionService } from "./services/custom-field-retention.service.js";
import { collectCustomFieldOwners } from "./utils/collect-custom-field-owners.util.js";

/** Singleton core module hosting custom field discovery, retention scheduler, and service. */
@Module({
  imports: [
    GraphQLModule.forFeature({ enums: [customFieldTypeEnum] }),
    DiscoveryModule,
    DynamicEnumModule,
    AuthModule,
    GraphQLConnectionModule,
    ScheduleModule,
    ValidatorModule,
    DatabaseModule.forFeature({ entities: [CustomFieldDefinition] }),
  ],
  providers: [
    CustomFieldDefinitionRepository,
    {
      provide: CUSTOM_FIELD_OWNERS,
      inject: [DiscoveryService, DynamicEnumRegistry],
      useFactory: collectCustomFieldOwners,
    },
    CustomFieldRetentionScheduler,
    CustomFieldRetentionService,
    CustomFieldService,
  ],
  exports: [CustomFieldService],
})
export class CustomFieldCoreModule {}
