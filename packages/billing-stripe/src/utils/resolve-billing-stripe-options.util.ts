import type { ConfigService } from "@nest-boot/config";

import type { BillingStripeModuleOptions } from "../interfaces/billing-stripe-module-options.interface.js";
import type { StripeBillingDriverOptions } from "../interfaces/stripe-billing-driver-options.interface.js";

/**
 * Merges explicit `BillingStripeModuleOptions` with `STRIPE_*` values from `ConfigService`.
 * @param options - Explicit module options passed to `forRoot` / `forRootAsync`.
 * @param configService - Nest Boot configuration service.
 * @returns Validated `StripeBillingDriverOptions`.
 * @throws {Error} When `webhookSecret` or both `apiKey` and `client` are missing.
 */
export function resolveBillingStripeOptions(
  options: BillingStripeModuleOptions = {},
  configService: ConfigService,
): StripeBillingDriverOptions {
  const apiKey = options.apiKey ?? configService.get("STRIPE_SECRET_KEY");
  const webhookSecret =
    options.webhookSecret ?? configService.get("STRIPE_WEBHOOK_SECRET");

  if (!webhookSecret?.trim()) {
    throw new Error(
      "BillingStripeModule requires `webhookSecret` or `STRIPE_WEBHOOK_SECRET`.",
    );
  }
  if (!options.client && !apiKey?.trim()) {
    throw new Error(
      "BillingStripeModule requires `apiKey` (or `STRIPE_SECRET_KEY`) or an explicit `client`.",
    );
  }

  return {
    ...options,
    apiKey,
    webhookSecret,
  };
}
