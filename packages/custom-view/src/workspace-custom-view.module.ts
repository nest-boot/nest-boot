import {
  DatabaseModule,
  type EntityPrimaryKeyOptions,
} from "@nest-boot/database";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { Module } from "@nestjs/common";

import { CUSTOM_VIEW_OPTIONS } from "./custom-view.constants.js";
import { CustomViewCoreModule } from "./custom-view-core.module.js";
import { CustomViewSchemaTransformer } from "./custom-view-schema.transformer.js";
import { WorkspaceCustomView } from "./entities/workspace-custom-view.entity.js";
import { WorkspaceCustomViewRepository } from "./repositories/workspace-custom-view.repository.js";
import { WorkspaceCustomViewResolver } from "./resolvers/workspace-custom-view.resolver.js";
import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
import { WorkspaceCustomViewService } from "./services/workspace-custom-view.service.js";

@Module({
  imports: [
    CustomViewCoreModule,
    DatabaseModule.forFeatureAsync({
      inject: [{ token: CUSTOM_VIEW_OPTIONS, optional: true }],
      useFactory: (options?: EntityPrimaryKeyOptions) => ({
        entities: [WorkspaceCustomView],
        primaryKey: options?.primaryKey,
      }),
    }),
    GraphQLConnectionModule,
  ],
  providers: [
    WorkspaceCustomViewRepository,
    WorkspaceCustomViewService,
    WorkspaceCustomViewResolver,
    {
      provide: CustomViewSchemaTransformer,
      inject: [CustomViewRegistryService, WorkspaceCustomViewService],
      useFactory: (
        registry: CustomViewRegistryService,
        service: WorkspaceCustomViewService,
      ) => new CustomViewSchemaTransformer(registry, "workspace", service),
    },
  ],
  exports: [WorkspaceCustomViewService],
})
export class WorkspaceCustomViewModule {}
