import { DatabaseModule } from "@nest-boot/database";
import { GraphQLQueryFieldFeature } from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { Module } from "@nestjs/common";

import { CustomViewCoreModule } from "./custom-view-core.module.js";
import { CustomViewQueryFeature } from "./custom-view-query.feature.js";
import { UserCustomViewRepository } from "./repositories/user-custom-view.repository.js";
import { UserCustomViewResolver } from "./resolvers/user-custom-view.resolver.js";
import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
import { UserCustomViewService } from "./services/user-custom-view.service.js";

@Module({
  imports: [CustomViewCoreModule, DatabaseModule, GraphQLConnectionModule],
  providers: [
    UserCustomViewRepository,
    UserCustomViewService,
    UserCustomViewResolver,
    {
      provide: GraphQLQueryFieldFeature,
      inject: [CustomViewRegistryService, UserCustomViewService],
      useFactory: (
        registry: CustomViewRegistryService,
        service: UserCustomViewService,
      ) => new CustomViewQueryFeature(registry, "user", service),
    },
  ],
  exports: [UserCustomViewService],
})
export class UserCustomViewModule {}
