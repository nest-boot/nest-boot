import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLQueryFieldFeature } from "@nest-boot/graphql";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { CustomViewQueryFeature } from "./custom-view-query.feature.js";
import { CustomViewRegistryService } from "./services/custom-view-registry.service.js";
import { UserCustomViewService } from "./services/user-custom-view.service.js";
import { WorkspaceCustomViewService } from "./services/workspace-custom-view.service.js";
@Module({
  imports: [
    DiscoveryModule,
    AuthModule,
    DatabaseModule,
    GraphQLConnectionModule,
    ValidatorModule,
  ],
  providers: [
    CustomViewQueryFeature,
    { provide: GraphQLQueryFieldFeature, useExisting: CustomViewQueryFeature },
    CustomViewRegistryService,
    UserCustomViewService,
    WorkspaceCustomViewService,
  ],
  exports: [UserCustomViewService, WorkspaceCustomViewService],
})
export class CustomViewCoreModule {}
