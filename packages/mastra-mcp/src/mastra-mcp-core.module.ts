import { Module } from "@nestjs/common";

import type { MastraMcpModuleOptions } from "./interfaces/mastra-mcp-module-options.interface.js";
import { MODULE_OPTIONS_TOKEN } from "./mastra-mcp.module-definition.js";
import { MastraMcpServerFactory } from "./mastra-mcp-server.factory.js";

/** Provides the singleton server factory to root and feature modules. */
@Module({
  providers: [
    {
      provide: MastraMcpServerFactory,
      inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: MastraMcpModuleOptions) =>
        new MastraMcpServerFactory(
          options ?? { name: "Workspace", version: "1.0.0", tools: [] },
        ),
    },
  ],
  exports: [MastraMcpServerFactory],
})
export class MastraMcpCoreModule {}
