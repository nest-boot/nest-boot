import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./mastra.module-definition.js";
import { MastraCoreModule } from "./mastra-core.module.js";

/** Provides the shared Mastra runtime without registering HTTP endpoints. */
@Module({ imports: [MastraCoreModule], exports: [MastraCoreModule] })
export class MastraModule extends ConfigurableModuleClass {}
