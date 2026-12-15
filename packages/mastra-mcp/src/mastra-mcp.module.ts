import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./mastra-mcp.module-definition.js";
import { MastraMcpCoreModule } from "./mastra-mcp-core.module.js";

/** Root registration mounts the workspace endpoint. Static imports share the MCP server factory. */
@Module({ imports: [MastraMcpCoreModule], exports: [MastraMcpCoreModule] })
export class MastraMcpModule extends ConfigurableModuleClass {}
