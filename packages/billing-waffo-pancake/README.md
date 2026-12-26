# @nest-boot/billing-waffo-pancake

Official Waffo Pancake Merchant of Record (MoR) driver module (`WaffoPancakeBillingDriver`) for [`@nest-boot/billing`](../billing).

## Capabilities

- Driver identifier: `"waffo-pancake"` (`POST /billing/webhooks/waffo-pancake`)
- Authenticated Waffo Pancake Checkout Sessions bound to workspace identity (`buyerIdentity`) for recurring subscriptions (`trialDays`), fixed Credits top-up packs, and dynamic custom-amount Credits top-ups (`customAmountPayment` + `priceSnapshot`), with unified `promotionCode` prefill
- Pre-authenticated Customer Portal links (`createCustomerPortalLink`) and direct subscription plan-change confirmation links (`createPlanChangeSession` via `checkout.authenticated.createPlanChange`, including `promotionCode`)
- Programmatic subscription cancellation (`orders.cancelSubscription`), reactivation (`auth.issueSessionToken` + `customer(token).reactivateSubscription`), and GraphQL subscription lookup (`fetchSubscription`)
- Cryptographic RSA-SHA256 webhook verification (`x-waffo-signature`) with ISO 4217 minor-unit conversion (`parseCurrencyMinorUnits`) for `order.completed`, `refund.succeeded`, and `subscription.*` lifecycle events

## Registration

Register `BillingWaffoPancakeModule.forRoot(...)` (or `forRootAsync(...)`) once in `AppModule` alongside `BillingModule.forRoot(...)`. `BillingModule` automatically discovers `WaffoPancakeBillingDriver` via `DiscoveryService`:

```ts
import { BillingModule } from "@nest-boot/billing";
import { BillingWaffoPancakeModule } from "@nest-boot/billing-waffo-pancake";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    BillingWaffoPancakeModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        merchantId: config.getOrThrow("WAFFO_MERCHANT_ID"),
        privateKey: config.getOrThrow("WAFFO_PRIVATE_KEY"),
        storeId: config.getOrThrow("WAFFO_STORE_ID"),
        defaultCurrency: "USD",
        customAmountPayment: {
          productId: config.getOrThrow("WAFFO_CUSTOM_AMOUNT_PRODUCT_ID"),
        },
      }),
    }),
    BillingModule.forRoot({
      defaultDriver: "waffo-pancake",
      catalog: {
        topUpPacks: [
          {
            key: "credits_1000",
            name: "1,000 Credits Pack",
            credits: 1000,
            expiresInDays: 365,
            providers: {
              "waffo-pancake": {
                productId: "PROD_credits1000",
                currency: "USD",
              },
            },
          },
        ],
      },
    }),
  ],
})
export class AppModule {}
```
