import { Module, type Provider } from "@nestjs/common";
import { Liquid } from "liquidjs";

import type { ViewModuleOptions } from "./types/view-module-options.type.js";
import { MODULE_OPTIONS_TOKEN } from "./view.module-definition.js";

const liquidProvider: Provider<Liquid> = {
  provide: Liquid,
  inject: [{ token: MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options: ViewModuleOptions = {}) =>
    new Liquid({
      ...options,
      outputEscape: options.outputEscape ?? "escape",
      root: options.root ?? ["views/"],
      partials: options.partials ?? ["views/partials/"],
      layouts: options.layouts ?? ["views/layouts/"],
      extname: options.extname ?? ".liquid",
    }),
};

/** Internal singleton core module providing the Liquid template engine. */
@Module({ providers: [liquidProvider], exports: [liquidProvider] })
export class ViewCoreModule {}
