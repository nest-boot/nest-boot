import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./tan-stack-start.module-definition.js";
import { TanStackStartCoreModule } from "./tan-stack-start-core.module.js";

/** Mount TanStack Start once with forRoot or forRootAsync in AppModule. */
@Module({ imports: [TanStackStartCoreModule] })
export class TanStackStartModule extends ConfigurableModuleClass {}
