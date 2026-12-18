import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module, type Provider } from "@nestjs/common";
import { Liquid } from "liquidjs";

import type { ViewModuleOptions } from "./types/view-module-options.type.js";
import { resolveViewOptions } from "./utils/resolve-view-options.util.js";
import { MODULE_OPTIONS_TOKEN } from "./view.constants.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./view.module-definition.js";

const viewOptionsProvider: Provider<ViewModuleOptions> = {
  provide: MODULE_OPTIONS_TOKEN,
  inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }, ConfigService],
  useFactory: resolveViewOptions,
};

const liquidProvider: Provider<Liquid> = {
  provide: Liquid,
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: (options: ViewModuleOptions) => new Liquid(options),
};

/** Internal singleton core module providing the Liquid template engine. */
@Module({
  imports: [ConfigModule],
  providers: [viewOptionsProvider, liquidProvider],
  exports: [liquidProvider],
})
export class ViewCoreModule {}
