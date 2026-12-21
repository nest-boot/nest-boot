import {
  DatabaseModule,
  type EntityPrimaryKeyOptions,
} from "@nest-boot/database";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { Module } from "@nestjs/common";

import { CUSTOM_VIEW_OPTIONS } from "./custom-view.constants.js";
import { CustomViewCoreModule } from "./custom-view-core.module.js";
import { CustomViewSchemaTransformer } from "./custom-view-schema.transformer.js";
import { UserCustomView } from "./entities/user-custom-view.entity.js";
import { UserCustomViewRepository } from "./repositories/user-custom-view.repository.js";
import { UserCustomViewResolver } from "./resolvers/user-custom-view.resolver.js";
import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
import { UserCustomViewService } from "./services/user-custom-view.service.js";

@Module({
  imports: [
    CustomViewCoreModule,
    DatabaseModule.forFeatureAsync({
      inject: [{ token: CUSTOM_VIEW_OPTIONS, optional: true }],
      useFactory: (options?: EntityPrimaryKeyOptions) => ({
        entities: [UserCustomView],
        primaryKey: options?.primaryKey,
      }),
    }),
    GraphQLConnectionModule,
  ],
  providers: [
    UserCustomViewRepository,
    UserCustomViewService,
    UserCustomViewResolver,
    {
      provide: CustomViewSchemaTransformer,
      inject: [CustomViewRegistryService, UserCustomViewService],
      useFactory: (
        registry: CustomViewRegistryService,
        service: UserCustomViewService,
      ) => new CustomViewSchemaTransformer(registry, "user", service),
    },
  ],
  exports: [UserCustomViewService],
})
export class UserCustomViewModule {}
