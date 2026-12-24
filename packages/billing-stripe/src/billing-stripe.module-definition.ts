import { ConfigurableModuleBuilder } from "@nest-boot/common";

import { BASE_MODULE_OPTIONS_TOKEN as STRIPE_BASE_OPTIONS_TOKEN } from "./billing-stripe.constants.js";
import { BillingStripeCoreModule } from "./billing-stripe-core.module.js";
import type { BillingStripeModuleOptions } from "./interfaces/billing-stripe-module-options.interface.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<BillingStripeModuleOptions>({
  optionsInjectionToken: STRIPE_BASE_OPTIONS_TOKEN,
})
  .setClassMethodName("forRoot")
  .setExtras({}, (definition, _extras, optionsHost) => {
    optionsHost.imports = [
      BillingStripeCoreModule,
      ...(optionsHost.imports ?? []),
    ];
    return definition;
  })
  .build({});
