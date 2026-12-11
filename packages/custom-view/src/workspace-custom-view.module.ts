import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { CustomViewCoreModule } from "./custom-view-core.module.js";
import { WorkspaceCustomView } from "./entities/workspace-custom-view.entity.js";
import { WorkspaceCustomViewResolver } from "./resolvers/workspace-custom-view.resolver.js";

@Module({
  imports: [
    CustomViewCoreModule,
    DatabaseModule.forFeature({ entities: [WorkspaceCustomView] }),
  ],
  providers: [WorkspaceCustomViewResolver],
})
export class WorkspaceCustomViewModule {}
