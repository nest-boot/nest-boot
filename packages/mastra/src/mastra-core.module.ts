import { Mastra } from "@mastra/core/mastra";
import { MASTRA } from "@mastra/nestjs";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { MODULE_OPTIONS_TOKEN } from "./mastra.constants.js";
import { MastraManager } from "./mastra.manager.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./mastra.module-definition.js";
import type { MastraModuleOptions } from "./types/mastra-module-options.type.js";
import { extractMastraCoreConfig } from "./utils/extract-mastra-core-config.util.js";

/** Shared Mastra runtime and discovery of agents, tools, and workflows. */
@Module({
  imports: [ConfigModule, DiscoveryModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: MastraModuleOptions) => options ?? {},
    },
    {
      provide: Mastra,
      inject: [MODULE_OPTIONS_TOKEN, ConfigService],
      useFactory: async (options: MastraModuleOptions, config: ConfigService) =>
        new Mastra(await extractMastraCoreConfig(options, config)),
    },
    { provide: MASTRA, useExisting: Mastra },
    MastraManager,
  ],
  exports: [MODULE_OPTIONS_TOKEN, MASTRA, Mastra],
})
export class MastraCoreModule {}
