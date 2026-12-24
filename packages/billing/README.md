# @nest-boot/billing

Workspace-scoped subscription billing, multi-driver checkout/portal routing, BullMQ webhook processing, and an atomic `BIGINT` Credits wallet ledger (FEFO + expiration write-offs + PostgreSQL RLS) for Nest Boot v8.

## Features

- **Workspace-Unified Tenancy & Native RLS**: Six MikroORM entities (`BillingWallet`, `BillingCustomer`, `BillingOrder`, `BillingSubscription`, `BillingCreditGrant`, `BillingCreditTransaction`) composed with `mixinWorkspace(BaseEntity)` and `@WorkspaceManyToOne`, plus restrictive PostgreSQL RLS policies preventing wallet deletion and enforcing append-only ledger immutability.
- **Zero-SDK Core & Automatic Driver Discovery**: Register one or more singleton `BillingDriver` modules (`@nest-boot/billing-stripe`, `@nest-boot/billing-waffo-pancake`, or custom drivers) in `AppModule`; `BillingModule` discovers them automatically via `DiscoveryService` and fails fast if any driver is non-singleton.
- **One-Way Separation of Subscriptions & Credits**: Recurring subscriptions stay provider-managed and grant cycle Credits on activation/renewal; one-time prepaid top-up packs grant Credits with configurable validity (365 days by default). Credits are spent only on usage and never purchase subscriptions.
- **Atomic `BIGINT` FEFO Credits Ledger**: Stores balances in integer micro-units (`scale = 6` by default, `1 Credit = 1_000_000` atomic units), locks `BillingWallet` with `PESSIMISTIC_WRITE`, consumes grants in `(priority ASC, expiresAt ASC NULLS LAST, createdAt ASC)` order, supports streaming overdraft absorption, idempotent `grant` / `consume` / `adjust`, refund reversals, and hourly `EXPIRE` write-offs.
- **Bounded Raw-Body Webhooks & Resource-First GraphQL**: Mounts `POST /billing/webhooks/:driver` (default `1 MiB` raw-body cap) enqueueing `ProcessBillingWebhookJob` on BullMQ, and exposes CASL-protected GraphQL queries (`billingPlans`, `billingTopUpPacks`, `billingWallet`, `activeBillingSubscription`, cursor connections) and mutations (`billingSubscriptionCheckoutCreate`, `billingTopUpCheckoutCreate`, `billingCustomTopUpCheckoutCreate`, `billingPortalSessionCreate`, `billingPlanChangeSessionCreate`, `billingSubscriptionCancel`, `billingSubscriptionResume`).

## Quick Start

Enable `rawBody: true` when creating the Nest Express application so webhook signatures can be verified against unparsed bytes, then register `BillingModule.forRoot` alongside a driver module in `AppModule`:

```ts
import { AuthModule } from "@nest-boot/auth";
import { BillingModule } from "@nest-boot/billing";
import { BillingStripeModule } from "@nest-boot/billing-stripe";
import { ConfigModule } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { QueueModule } from "@nest-boot/queue";
import { ScheduleModule } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    ConfigModule,
    DatabaseModule.forRoot(),
    ValidatorModule.forRoot(),
    QueueModule.forRoot(),
    ScheduleModule.forRoot(),
    GraphQLModule.forRoot(),
    AuthModule.forRoot({
      features: { workspace: { enabled: true } },
    }),
    BillingStripeModule.forRoot({
      apiKey: process.env.STRIPE_SECRET_KEY,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    }),
    BillingModule.forRoot({
      defaultDriver: "stripe",
      credit: {
        code: "credits",
        scale: 6,
        defaultTopUpExpiresInDays: 365,
      },
      catalog: {
        plans: [
          {
            key: "pro_monthly",
            name: "Pro Monthly",
            includedCredits: 500,
            features: ["ai_agent"],
            providers: {
              stripe: { productId: "price_pro_monthly" },
            },
          },
        ],
        topUpPacks: [
          {
            key: "credits_1000",
            name: "1,000 Credits Pack",
            credits: 1000,
            expiresInDays: 365,
            providers: {
              stripe: { productId: "price_credits_1000" },
            },
          },
        ],
      },
    }),
  ],
})
export class AppModule {}
```

Import static `BillingModule` in domain feature modules to inject `BillingCreditService`, `BillingSubscriptionService`, `BillingCheckoutService`, `BillingCatalogService`, or `BillingService`.
