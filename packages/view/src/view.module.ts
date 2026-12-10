import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./view.module-definition.js";
import { ViewCoreModule } from "./view-core.module.js";

/**
 * Template rendering module powered by LiquidJS.
 *
 * Provides a configured `Liquid` instance. Call `ViewModule.forRoot()` /
 * `forRootAsync(...)` in `AppModule` and import `ViewModule` directly in
 * feature modules.
 */
@Module({ imports: [ViewCoreModule], exports: [ViewCoreModule] })
export class ViewModule extends ConfigurableModuleClass {}
