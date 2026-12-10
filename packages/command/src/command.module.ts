import { RequestContextModule } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { CommandRegistry } from "./command.registry.js";

/** Provides command discovery for the CLI context created by CommandFactory. */
@Module({
  imports: [DiscoveryModule, RequestContextModule],
  providers: [CommandRegistry],
  exports: [CommandRegistry],
})
export class CommandModule {}
