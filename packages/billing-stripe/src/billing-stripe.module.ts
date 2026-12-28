import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./billing-stripe.module-definition.js";
import { BillingStripeCoreModule } from "./billing-stripe-core.module.js";

/**
 * Registers `StripeBillingDriver` with `@nest-boot/billing` via NestJS dependency injection.
 * Call `BillingStripeModule.forRoot(...)` / `forRootAsync(...)` once in `AppModule` to enable Stripe,
 * and import static `BillingStripeModule` in feature modules injecting `StripeBillingDriver` or `Stripe`.
 */
@Module({
  imports: [BillingStripeCoreModule],
  exports: [BillingStripeCoreModule],
})
export class BillingStripeModule extends ConfigurableModuleClass {}
