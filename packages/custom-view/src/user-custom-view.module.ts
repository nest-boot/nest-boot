import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

import { CustomViewCoreModule } from "./custom-view-core.module.js";
import { UserCustomView } from "./entities/user-custom-view.entity.js";
import { UserCustomViewResolver } from "./resolvers/user-custom-view.resolver.js";

@Module({
  imports: [
    CustomViewCoreModule,
    DatabaseModule.forFeature({ entities: [UserCustomView] }),
  ],
  providers: [UserCustomViewResolver],
})
export class UserCustomViewModule {}
