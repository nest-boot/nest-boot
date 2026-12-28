# Module Wiring, Catalogs, Custom Drivers, Credits Usage & GraphQL Operations

## 1. Root Bootstrap & `AppModule` Setup

Enable `rawBody: true` in `src/main.ts` so `BillingWebhookController` receives the exact byte buffer signed by Stripe (`stripe-signature`) or Waffo Pancake (`x-waffo-signature`):

```ts
import { Logger } from "@nest-boot/logger";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

import { AppModule } from "./app/app.module.js";

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  app.useLogger(await app.resolve(Logger));
  return app;
}
```

Register driver modules, `BillingModule.forRootAsync`, and CASL rules in `src/app/app.module.ts`:

```ts
import { AuthModule } from "@nest-boot/auth";
import {
  BillingCreditGrant,
  BillingCreditTransaction,
  BillingModule,
  BillingOrder,
  BillingSubscription,
  BillingWallet,
} from "@nest-boot/billing";
import { BillingStripeModule } from "@nest-boot/billing-stripe";
import { BillingWaffoPancakeModule } from "@nest-boot/billing-waffo-pancake";
import { ConfigModule, ConfigService } from "@nest-boot/config";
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
    AuthModule.forRootAsync({
      features: {
        workspace: {
          enabled: true,
          permissions: ["billing:read", "billing:write"] as const,
          roles: {
            owner: ["billing:read", "billing:write"],
            admin: ["billing:read", "billing:write"],
            member: ["billing:read"],
          },
        },
      },
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        baseURL: config.getOrThrow("APP_URL"),
        buildAbility: ({ builder, workspacePermissions }) => {
          if (workspacePermissions.includes("billing:read")) {
            builder.can("read", BillingWallet);
            builder.can("read", BillingOrder);
            builder.can("read", BillingSubscription);
            builder.can("read", BillingCreditGrant);
            builder.can("read", BillingCreditTransaction);
          }
          if (workspacePermissions.includes("billing:write")) {
            builder.can(
              ["read", "write", "create", "update", "delete"],
              BillingOrder,
            );
            builder.can(
              ["read", "write", "create", "update", "delete"],
              BillingSubscription,
            );
          }
        },
      }),
    }),
    BillingStripeModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        apiKey: config.getOrThrow("STRIPE_SECRET_KEY"),
        webhookSecret: config.getOrThrow("STRIPE_WEBHOOK_SECRET"),
      }),
    }),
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
      defaultDriver: "stripe",
      webhookController: {
        path: "billing/webhooks",
        maxBodyBytes: 1_048_576,
      },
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
            trialDays: 14,
            features: ["ai_agent", "priority_export"],
            providers: {
              stripe: { productId: "price_pro_monthly" },
              "waffo-pancake": {
                productId: "PROD_pro_monthly",
                currency: "USD",
              },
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
              "waffo-pancake": {
                productId: "PROD_credits_1000",
                currency: "USD",
              },
            },
          },
        ],
        customTopUp: {
          currency: "USD",
          unitAmount: 100,
          creditsPerUnit: 100,
          minCredits: 100,
          maxCredits: 100_000,
          expiresInDays: 365,
        },
      },
    }),
  ],
})
export class AppModule {}
```

## 2. Consuming, Granting & Adjusting Credits in Feature Services

Import static `BillingModule` in a domain module and inject `BillingCreditService`, `BillingCatalogService`, and `BillingSubscriptionService`:

```ts
import type { Workspace, WorkspaceMember } from "@nest-boot/auth";
import {
  BillingCatalogService,
  BillingCreditGrantSource,
  BillingCreditService,
  BillingSubscriptionService,
} from "@nest-boot/billing";
import { ForbiddenException, Injectable } from "@nestjs/common";

@Injectable()
export class AiUsageService {
  constructor(
    private readonly billingCatalogService: BillingCatalogService,
    private readonly billingCreditService: BillingCreditService,
    private readonly billingSubscriptionService: BillingSubscriptionService,
  ) {}

  async runMeteredCompletion(params: {
    workspace: Workspace;
    member: WorkspaceMember;
    requestId: string;
    usedCreditsDecimal: string;
  }): Promise<void> {
    const unlocked = await this.billingSubscriptionService.hasFeature(
      params.workspace.id,
      "ai_agent",
    );
    if (!unlocked) {
      throw new ForbiddenException("Upgrade to Pro to use the AI agent.");
    }

    // 1. Preflight check before starting the upstream LLM stream
    await this.billingCreditService.assertSufficientCredits(
      params.workspace.id,
      this.billingCatalogService.toAtomic("0.01"),
    );

    // 2. Post-stream FEFO deduction (idempotent by requestId; slight overrun absorbed automatically)
    await this.billingCreditService.consume({
      workspaceId: params.workspace.id,
      amount: this.billingCatalogService.toAtomic(params.usedCreditsDecimal),
      idempotencyKey: `ai_run:${params.requestId}`,
      actor: params.member,
      description: "AI agent completion",
      metadata: { requestId: params.requestId },
    });
  }

  async grantWelcomeBonus(workspaceId: string): Promise<void> {
    await this.billingCreditService.grant({
      workspaceId,
      amount: this.billingCatalogService.toAtomic(50),
      source: BillingCreditGrantSource.BONUS,
      idempotencyKey: `welcome_bonus:${workspaceId}`,
      description: "Workspace onboarding bonus",
    });
  }
}
```

### FEFO Priority & Ledger Invariants

- Default deduction priorities (`BILLING_GRANT_PRIORITY`, lower runs first): `SUBSCRIPTION` (`10`) -> `BONUS` (`20`) -> `MANUAL` (`25`) -> `TOP_UP` (`30`). Within equal priority, earlier `expiresAt` (`ASC NULLS LAST`) and earlier `createdAt` drain first.
- `getBalance` / `BillingWallet.availableBalance` immediately subtract expired unsettled grants before the hourly cron runs, so expired Credits can never be spent.
- Across all operations (`grant`, `consume`, `adjust`, `revokeOrderGrants`, `expireDueGrants`), `sum(BillingCreditTransaction.delta) === BillingWallet.creditBalance`.

## 3. GraphQL Operations (Resource-First)

- **Queries**: `billingPlans`, `billingTopUpPacks`, `billingWallet` (`creditBalance`, `availableBalance`, `formattedAvailableBalance`, `creditCode`, `creditScale`), `activeBillingSubscription(name)`, `billingSubscriptions`, `billingSubscriptionsCount`, `billingOrders`, `billingOrdersCount`, `billingCreditGrants`, `billingCreditGrantsCount`, `billingCreditTransactions`, `billingCreditTransactionsCount`, plus nested `findByParent` / `countByParent` connections on `BillingOrder` (`creditGrants*`, `creditTransactions*`), `BillingSubscription` (`creditGrants*`, `creditTransactions*`), and `BillingCreditGrant` (`creditTransactions*`).
- **Mutations**:
  - `billingSubscriptionCheckoutCreate(input: BillingCheckoutSessionCreateInput!): BillingCheckoutSession!` (pass readable `promotionCode`, such as `"LAUNCH50"`, or `allowPromotionCodes: true`; `StripeBillingDriver` resolves `promotionCode` to `promo_...` automatically and omits conflicting `allow_promotion_codes`)
  - `billingTopUpCheckoutCreate(input: BillingCheckoutSessionCreateInput!): BillingCheckoutSession!`
  - `billingCustomTopUpCheckoutCreate(input: BillingCustomTopUpCheckoutCreateInput!): BillingCheckoutSession!`
  - `billingPortalSessionCreate(input: BillingPortalSessionCreateInput): BillingPortalSession!`
  - `billingPlanChangeSessionCreate(input: BillingPlanChangeSessionCreateInput!): BillingPlanChangeSession!` (also supports `promotionCode`)
  - `billingSubscriptionCancel(input: BillingSubscriptionCancelInput): BillingSubscription!`
  - `billingSubscriptionResume(input: BillingSubscriptionResumeInput): BillingSubscription!`

## 4. Custom `BillingDriver` Implementation

Extend `BillingDriver` as a default singleton `@Injectable()` provider and export or register its module in `AppModule`:

```ts
import {
  BillingDriver,
  type BillingDriverCapabilities,
  type CheckoutSessionResult,
  type CreateCheckoutSessionParams,
  type NormalizedBillingEvent,
} from "@nest-boot/billing";
import { Injectable } from "@nestjs/common";

@Injectable()
export class CustomGatewayBillingDriver extends BillingDriver {
  readonly name = "custom-gateway";

  readonly capabilities: BillingDriverCapabilities = {
    subscription: false,
    oneTimePayment: true,
    customAmountPayment: false,
    customerPortal: false,
    planChangeSession: false,
    apiCancelSubscription: false,
    apiResumeSubscription: false,
    fetchSubscription: false,
  };

  createCheckoutSession(
    params: CreateCheckoutSessionParams,
  ): Promise<CheckoutSessionResult> {
    return Promise.resolve({
      externalSessionId: `sess_${params.orderId}`,
      checkoutUrl: `https://pay.example.com/${params.orderId}`,
    });
  }

  parseWebhook(
    _rawBody: Buffer,
    _headers: Readonly<Record<string, string | string[] | undefined>>,
  ): Promise<NormalizedBillingEvent[]> {
    return Promise.resolve([]);
  }
}
```
