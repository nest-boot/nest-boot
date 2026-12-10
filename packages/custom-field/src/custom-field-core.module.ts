import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule, DiscoveryService } from "@nestjs/core";

import { CUSTOM_FIELD_OWNERS } from "./custom-field.constants.js";
import { CustomFieldEnumRegistry } from "./custom-field-enum-registry.js";
import { CustomFieldDefinition } from "./entities/custom-field-definition.entity.js";
import { CustomFieldOwnerResolver } from "./resolvers/custom-field-owner.resolver.js";
import { CustomFieldRetentionScheduler } from "./schedulers/custom-field-retention.scheduler.js";
import { CustomFieldService } from "./services/custom-field.service.js";
import { CustomFieldRetentionService } from "./services/custom-field-retention.service.js";
import type { CustomFieldOwnerClass } from "./types/custom-field-owner-class.type.js";
import { collectCustomFieldOwners } from "./utils/collect-custom-field-owners.util.js";

/** Singleton core module hosting custom field discovery, enum registry, retention scheduler, and service. */
@Module({
  imports: [
    DiscoveryModule,
    AuthModule,
    GraphQLConnectionModule,
    ScheduleModule,
    ValidatorModule,
    DatabaseModule.forFeature({ entities: [CustomFieldDefinition] }),
  ],
  providers: [
    {
      provide: CUSTOM_FIELD_OWNERS,
      inject: [DiscoveryService],
      useFactory: collectCustomFieldOwners,
    },
    {
      provide: CustomFieldEnumRegistry,
      inject: [CUSTOM_FIELD_OWNERS],
      useFactory: (owners: ReadonlyMap<string, CustomFieldOwnerClass>) =>
        new CustomFieldEnumRegistry(owners),
    },
    CustomFieldOwnerResolver,
    CustomFieldRetentionScheduler,
    CustomFieldRetentionService,
    CustomFieldService,
  ],
  exports: [CustomFieldService, CUSTOM_FIELD_OWNERS],
})
export class CustomFieldCoreModule {}
