/** Injection token for raw options passed to `BillingStripeModule.forRoot` / `forRootAsync`. */
export const BASE_MODULE_OPTIONS_TOKEN = Symbol(
  "BILLING_STRIPE_BASE_MODULE_OPTIONS_TOKEN",
);

/** Injection token for resolved `BillingStripeModuleOptions`. */
export const MODULE_OPTIONS_TOKEN = Symbol(
  "BILLING_STRIPE_MODULE_OPTIONS_TOKEN",
);
