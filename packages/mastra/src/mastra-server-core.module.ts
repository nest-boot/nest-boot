import {
  MastraService,
  RouteHandlerService,
  ShutdownService,
} from "@mastra/nestjs";
import { Module } from "@nestjs/common";

import { MastraModule } from "./mastra.module.js";

/** Shares one configured server adapter across root and feature imports. */
@Module({
  imports: [MastraModule],
  providers: [MastraService, RouteHandlerService, ShutdownService],
  exports: [MastraService, RouteHandlerService, ShutdownService],
})
export class MastraServerCoreModule {}
