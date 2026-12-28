# @nest-boot/billing-stripe

Official Stripe payment gateway driver module (`StripeBillingDriver`) for [`@nest-boot/billing`](../billing).

## Capabilities

- Driver identifier: `"stripe"` (`POST /billing/webhooks/stripe`)
- Hosted Stripe Checkout Sessions for recurring subscriptions (`mode: "subscription"`, `trialDays`), fixed Credits top-up packs, and dynamic custom-amount Credits top-ups (`price_data`), with automatic human-readable `promotionCode` resolution (`promotionCodes.list` -> `promo_...`)
- Hosted Stripe Customer Billing Portal sessions (`createPortalSession`, lazily provisioning a Stripe Customer when opened before the first purchase) and direct subscription plan-change confirmation sessions (`createPlanChangeSession` via `flow_data.type = "subscription_update_confirm"`, including `promotionCode` discounts)
- Programmatic subscription cancellation (`cancel_at_period_end: true` or immediate `cancel`) and resumption (`cancel_at_period_end: false`)
- Remote subscription snapshot lookup (`fetchSubscription`)
- Cryptographic HMAC-SHA256 webhook verification (`stripe-signature`) normalizing `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.*`, and `charge.refunded`

## Registration

Register `BillingStripeModule.forRoot(...)` (or `forRootAsync(...)`) once in `AppModule` alongside `BillingModule.forRoot(...)`. `BillingModule` automatically discovers `StripeBillingDriver` via `DiscoveryService`:

```ts
import { BillingModule } from "@nest-boot/billing";
import { BillingStripeModule } from "@nest-boot/billing-stripe";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    BillingStripeModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        apiKey: config.getOrThrow("STRIPE_SECRET_KEY"),
        webhookSecret: config.getOrThrow("STRIPE_WEBHOOK_SECRET"),
      }),
    }),
    BillingModule.forRoot({
      defaultDriver: "stripe",
      catalog: {
        plans: [
          {
            key: "pro_monthly",
            name: "Pro Monthly",
            includedCredits: 500,
            providers: {
              stripe: { productId: "price_123" },
            },
          },
        ],
      },
    }),
  ],
})
export class AppModule {}
```
