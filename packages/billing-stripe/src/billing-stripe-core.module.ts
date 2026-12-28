import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";
import Stripe from "stripe";

import {
  BASE_MODULE_OPTIONS_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./billing-stripe.constants.js";
import { StripeBillingDriver } from "./drivers/stripe-billing.driver.js";
import { resolveBillingStripeOptions } from "./utils/resolve-billing-stripe-options.util.js";

/**
 * Singleton core module providing `StripeBillingDriver` and `Stripe` for automatic discovery
 * by `@nest-boot/billing`'s `BillingDriverRegistry`.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
      ],
      useFactory: resolveBillingStripeOptions,
    },
    StripeBillingDriver,
    {
      provide: Stripe,
      inject: [StripeBillingDriver],
      useFactory: (driver: StripeBillingDriver) => driver.getClient(),
    },
  ],
  exports: [StripeBillingDriver, Stripe],
})
export class BillingStripeCoreModule {}
