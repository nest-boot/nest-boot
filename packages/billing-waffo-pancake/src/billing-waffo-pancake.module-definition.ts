import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { BASE_MODULE_OPTIONS_TOKEN as WAFFO_BASE_OPTIONS_TOKEN } from "./billing-waffo-pancake.constants.js";
import { BillingWaffoPancakeCoreModule } from "./billing-waffo-pancake-core.module.js";
import type { BillingWaffoPancakeModuleOptions } from "./types/billing-waffo-pancake-module-options.type.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<BillingWaffoPancakeModuleOptions>({
  optionsInjectionToken: WAFFO_BASE_OPTIONS_TOKEN,
})
  .setClassMethodName("forRoot")
  .setExtras({}, (definition, _extras, optionsHost) => {
    optionsHost.imports = [
      BillingWaffoPancakeCoreModule,
      ...(optionsHost.imports ?? []),
    ];
    return definition;
  })
  .build({});
