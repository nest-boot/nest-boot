import { EntityManager } from "@mikro-orm/core";
import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { AuthModule, Workspace } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule, GraphQLSchemaHost } from "@nest-boot/graphql";
import { LoggerModule } from "@nest-boot/logger";
import { QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { BadRequestException, Injectable } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { BILLING_GRANT_PRIORITY } from "../../src/billing.constants.js";
import { BillingModule } from "../../src/billing.module.js";
import { BillingDriver } from "../../src/drivers/billing.driver.js";
import { BillingCreditTransaction } from "../../src/entities/billing-credit-transaction.entity.js";
import { BillingWallet } from "../../src/entities/billing-wallet.entity.js";
import { BillingCreditGrantSource } from "../../src/enums/billing-credit-grant-source.enum.js";
import { BillingCreditGrantStatus } from "../../src/enums/billing-credit-grant-status.enum.js";
import { BillingCreditTransactionType } from "../../src/enums/billing-credit-transaction-type.enum.js";
import { BillingOrderStatus } from "../../src/enums/billing-order-status.enum.js";
import { BillingSubscriptionStatus } from "../../src/enums/billing-subscription-status.enum.js";
import { BillingInsufficientCreditsError } from "../../src/errors/billing-insufficient-credits.error.js";
import type { CancelSubscriptionParams } from "../../src/interfaces/cancel-subscription-params.interface.js";
import type { CreateCheckoutSessionParams } from "../../src/interfaces/create-checkout-session-params.interface.js";
import type { CreatePlanChangeSessionParams } from "../../src/interfaces/create-plan-change-session-params.interface.js";
import type { CreatePortalSessionParams } from "../../src/interfaces/create-portal-session-params.interface.js";
import type { ResumeSubscriptionParams } from "../../src/interfaces/resume-subscription-params.interface.js";
import { ProcessBillingWebhookJob } from "../../src/jobs/process-billing-webhook.job.js";
import { ProcessBillingWebhookProcessor } from "../../src/processors/process-billing-webhook.processor.js";
import { BillingCreditGrantRepository } from "../../src/repositories/billing-credit-grant.repository.js";
import { BillingCreditTransactionRepository } from "../../src/repositories/billing-credit-transaction.repository.js";
import { BillingOrderRepository } from "../../src/repositories/billing-order.repository.js";
import { BillingSubscriptionRepository } from "../../src/repositories/billing-subscription.repository.js";
import { BillingWalletRepository } from "../../src/repositories/billing-wallet.repository.js";
import { BillingCreditExpirationScheduler } from "../../src/schedulers/billing-credit-expiration.scheduler.js";
import { BillingCatalogService } from "../../src/services/billing-catalog.service.js";
import { BillingCheckoutService } from "../../src/services/billing-checkout.service.js";
import { BillingCreditService } from "../../src/services/billing-credit.service.js";
import { BillingSubscriptionService } from "../../src/services/billing-subscription.service.js";
import { BillingWalletService } from "../../src/services/billing-wallet.service.js";
import { BillingWebhookService } from "../../src/services/billing-webhook.service.js";
import type { NormalizedBillingEvent } from "../../src/types/normalized-billing-event.type.js";

abstract class MockPaymentDriver extends BillingDriver {
  readonly capabilities = {
    subscription: true,
    oneTimePayment: true,
    customAmountPayment: true,
    customerPortal: true,
    planChangeSession: true,
    apiCancelSubscription: true,
    apiResumeSubscription: true,
    fetchSubscription: true,
  };

  readonly canceledIds: string[] = [];
  readonly resumedIds: string[] = [];
  nextWebhookEvents: NormalizedBillingEvent[] = [];

  async createCheckoutSession(params: CreateCheckoutSessionParams) {
    return await Promise.resolve({
      externalSessionId: `sess_${this.name}_${params.orderId}`,
      checkoutUrl: `https://${this.name}.test/checkout/${params.orderId}`,
      externalCustomerId:
        params.externalCustomerId ?? `cus_${this.name}_${params.workspaceId}`,
      expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    });
  }

  override async createPortalSession(params: CreatePortalSessionParams) {
    const externalCustomerId =
      params.externalCustomerId ??
      `cus_portal_${this.name}_${params.workspaceId}`;
    return await Promise.resolve({
      portalUrl: `https://${this.name}.test/portal/${externalCustomerId}`,
      externalCustomerId,
    });
  }

  override async createPlanChangeSession(
    params: CreatePlanChangeSessionParams,
  ) {
    return await Promise.resolve({
      externalSessionId: `pc_${this.name}_${params.targetPlanKey}`,
      url: `https://${this.name}.test/plan-change/${params.externalSubscriptionId}/${params.targetExternalProductId}`,
      externalCustomerId:
        params.externalCustomerId ?? `cus_${this.name}_${params.workspaceId}`,
    });
  }

  override async cancelSubscription(params: CancelSubscriptionParams) {
    this.canceledIds.push(params.externalSubscriptionId);
    await Promise.resolve();
  }

  override async resumeSubscription(params: ResumeSubscriptionParams) {
    this.resumedIds.push(params.externalSubscriptionId);
    await Promise.resolve();
  }

  async parseWebhook() {
    return await Promise.resolve(this.nextWebhookEvents);
  }
}

@Injectable()
class StripeMockDriver extends MockPaymentDriver {
  readonly name = "stripe";
}

@Injectable()
class WaffoMockDriver extends MockPaymentDriver {
  readonly name = "waffo-pancake";
}

let moduleRef: TestingModule;
let orm: MikroORM;
const enqueuedJobs: { driver: string; event: NormalizedBillingEvent }[] = [];

beforeAll(async () => {
  const compiled = await Test.createTestingModule({
    imports: [
      LoggerModule.forRoot(),
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
      }),
      AuthModule.forRoot({
        features: { workspace: { enabled: true } },
      }),
      GraphQLModule.forRoot({
        autoSchemaFile: true,
        graphiql: false,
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
              features: ["ai_agent", "advanced_export"],
              providers: {
                stripe: { productId: "price_pro_monthly" },
                "waffo-pancake": {
                  productId: "PROD_pro_monthly",
                  currency: "USD",
                },
              },
            },
            {
              key: "team_monthly",
              name: "Team Monthly",
              includedCredits: 2000,
              features: ["ai_agent", "advanced_export", "sso"],
              providers: {
                stripe: { productId: "price_team_monthly" },
                "waffo-pancake": {
                  productId: "PROD_team_monthly",
                  currency: "USD",
                },
              },
            },
          ],
          topUpPacks: [
            {
              key: "pack_1000",
              name: "1,000 Credits Pack",
              credits: 1000,
              expiresInDays: 365,
              providers: {
                stripe: { productId: "price_pack_1000" },
                "waffo-pancake": {
                  productId: "PROD_pack_1000",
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
            maxCredits: 50_000,
            expiresInDays: 365,
          },
        },
      }),
    ],
    providers: [StripeMockDriver, WaffoMockDriver],
  })
    .overrideProvider(QueueManager)
    .useValue({ getQueues: () => [], waitForStop: () => Promise.resolve() })
    .overrideProvider(ScheduleRegistry)
    .useValue({ get: () => undefined })
    .compile();

  try {
    await compiled.init();
    vi.spyOn(
      compiled.get(ProcessBillingWebhookJob),
      "enqueue",
    ).mockImplementation(
      async (driver: string, event: NormalizedBillingEvent) => {
        enqueuedJobs.push({ driver, event });
        await Promise.resolve();
      },
    );
    orm = compiled.get(MikroORM);
    await orm.em.execute("create role authenticated");
    await orm.em.execute("create role anonymous");
    await orm.schema.create();
    await orm.em.execute(
      "grant select, insert, update, delete on all tables in schema public to authenticated, anonymous",
    );
    moduleRef = compiled;
  } catch (error) {
    await compiled.close();
    throw error;
  }
});

afterAll(async () => {
  await moduleRef?.close();
});

/**
 * Seeds isolated workspaces and resets mock driver state against the compiled `TestingModule`.
 * @returns Test harness resolved from the Nest DI container.
 */
async function createBillingHarness() {
  const em = orm.em.fork();
  const workspaceA = em.create(Workspace, {
    name: "Workspace Alpha",
    slug: `alpha-${Math.random().toString(36).slice(2, 8)}`,
  });
  const workspaceB = em.create(Workspace, {
    name: "Workspace Beta",
    slug: `beta-${Math.random().toString(36).slice(2, 8)}`,
  });
  await em.flush();

  const stripeDriver = moduleRef.get(StripeMockDriver);
  const waffoDriver = moduleRef.get(WaffoMockDriver);
  stripeDriver.canceledIds.length = 0;
  stripeDriver.resumedIds.length = 0;
  stripeDriver.nextWebhookEvents = [];
  waffoDriver.canceledIds.length = 0;
  waffoDriver.resumedIds.length = 0;
  waffoDriver.nextWebhookEvents = [];
  enqueuedJobs.length = 0;

  const schema = moduleRef.get(GraphQLSchemaHost).schema;
  expect(schema.getType("BillingWallet")).toBeDefined();
  expect(schema.getType("BillingPlan")).toBeDefined();
  expect(schema.getType("BillingTopUpPack")).toBeDefined();
  expect(schema.getType("BillingCheckoutSession")).toBeDefined();
  expect(schema.getType("BillingPortalSession")).toBeDefined();
  expect(schema.getType("BillingCheckoutSessionCreateInput")).toBeDefined();
  expect(schema.getType("BillingCustomTopUpCheckoutCreateInput")).toBeDefined();
  expect(schema.getType("BillingPortalSessionCreateInput")).toBeDefined();
  expect(schema.getType("BillingSubscriptionCancelInput")).toBeDefined();
  expect(schema.getType("BillingSubscriptionResumeInput")).toBeDefined();
  const queryFields = schema.getQueryType()?.getFields() ?? {};
  expect(queryFields.billingPlans).toBeDefined();
  expect(queryFields.billingTopUpPacks).toBeDefined();
  const mutationFields = schema.getMutationType()?.getFields() ?? {};
  expect(mutationFields.billingSubscriptionCheckoutCreate).toBeDefined();
  expect(mutationFields.billingTopUpCheckoutCreate).toBeDefined();
  expect(mutationFields.billingCustomTopUpCheckoutCreate).toBeDefined();
  expect(mutationFields.billingPortalSessionCreate).toBeDefined();
  expect(mutationFields.billingSubscriptionCancel).toBeDefined();
  expect(mutationFields.billingSubscriptionResume).toBeDefined();

  return {
    em,
    moduleRef: moduleRef.get(ModuleRef),
    workspaceA,
    workspaceB,
    stripeDriver,
    waffoDriver,
    catalogService: moduleRef.get(BillingCatalogService),
    walletService: moduleRef.get(BillingWalletService),
    creditService: moduleRef.get(BillingCreditService),
    subscriptionService: moduleRef.get(BillingSubscriptionService),
    checkoutService: moduleRef.get(BillingCheckoutService),
    webhookService: moduleRef.get(BillingWebhookService),
    enqueuedJobs,
    walletRepo: moduleRef.get(BillingWalletRepository),
    orderRepo: moduleRef.get(BillingOrderRepository),
    subRepo: moduleRef.get(BillingSubscriptionRepository),
    grantRepo: moduleRef.get(BillingCreditGrantRepository),
    txRepo: moduleRef.get(BillingCreditTransactionRepository),
  };
}

describe("Workspace Billing, Credits Ledger, Multi-Driver Webhooks & RLS (PGlite)", () => {
  it("enforces priority + FEFO Credit consumption, idempotency, overdraft absorption, and expiration", async () => {
    const h = await createBillingHarness();

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, h.em);
        const wsId = h.workspaceA.id;
        const now = Date.now();

        // 1. Grant two 1-year top-up buckets (different expiration dates) + 1 subscription cycle bucket
        const laterTopUp = await h.creditService.grant({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(1000), // 1000 Credits
          source: BillingCreditGrantSource.TOP_UP,
          priority: BILLING_GRANT_PRIORITY.TOP_UP,
          expiresAt: new Date(now + 365 * 86_400_000),
          idempotencyKey: "topup:later",
        });

        const earlierTopUp = await h.creditService.grant({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(400), // 400 Credits, expires sooner (200d)
          source: BillingCreditGrantSource.TOP_UP,
          priority: BILLING_GRANT_PRIORITY.TOP_UP,
          expiresAt: new Date(now + 200 * 86_400_000),
          idempotencyKey: "topup:earlier",
        });

        const subGrant = await h.creditService.grant({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(300), // 300 Credits, highest priority (10)
          source: BillingCreditGrantSource.SUBSCRIPTION,
          priority: BILLING_GRANT_PRIORITY.SUBSCRIPTION,
          expiresAt: new Date(now + 30 * 86_400_000),
          idempotencyKey: "sub:cycle1",
        });

        // Duplicate grant idempotency check
        const duplicateGrant = await h.creditService.grant({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(300),
          source: BillingCreditGrantSource.SUBSCRIPTION,
          idempotencyKey: "sub:cycle1",
        });
        expect(duplicateGrant.id).toBe(subGrant.id);

        // Total = 300 + 400 + 1000 = 1700 Credits
        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(1700),
        );

        // 2. Consume 800 Credits: must drain subGrant (300) -> earlierTopUp (400) -> 100 from laterTopUp
        const consumed = await h.creditService.consume({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(800),
          idempotencyKey: "run:chat_1",
          description: "Agent chat completion",
        });

        expect(consumed.deduplicated).toBe(false);
        expect(consumed.overdraftAmount).toBe(0n);
        expect(consumed.balanceAfter).toBe(h.catalogService.toAtomic(900));
        expect(consumed.allocations).toEqual([
          {
            grantId: subGrant.id,
            amount: h.catalogService.toAtomic(300).toString(),
          },
          {
            grantId: earlierTopUp.id,
            amount: h.catalogService.toAtomic(400).toString(),
          },
          {
            grantId: laterTopUp.id,
            amount: h.catalogService.toAtomic(100).toString(),
          },
        ]);

        // Idempotent consume replay returns original result without double deduction
        const replay = await h.creditService.consume({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(800),
          idempotencyKey: "run:chat_1",
        });
        expect(replay.deduplicated).toBe(true);
        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(900),
        );

        // 3. Strict mode rejects over-consumption; default streaming mode allows slight overdraft & absorbs on next top-up
        await expect(
          h.creditService.consume({
            workspaceId: wsId,
            amount: h.catalogService.toAtomic(1000),
            allowOverdraft: false,
          }),
        ).rejects.toBeInstanceOf(BillingInsufficientCreditsError);

        const overdraftResult = await h.creditService.consume({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(950),
        });
        expect(overdraftResult.overdraftAmount).toBe(
          h.catalogService.toAtomic(50),
        );
        expect(overdraftResult.balanceAfter).toBe(
          h.catalogService.toAtomic(-50),
        );
        expect(await h.creditService.check(wsId, 1n)).toBe(false);

        // Next grant of 200 Credits absorbs the -50 debt cleanly -> remainingAmount = 150, wallet = 150
        const recoveryGrant = await h.creditService.grant({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(200),
          source: BillingCreditGrantSource.BONUS,
          expiresAt: new Date(now - 1000), // Already expired 1s ago!
          idempotencyKey: "bonus:expired_sample",
        });
        expect(recoveryGrant.remainingAmount).toBe(
          h.catalogService.toAtomic(150),
        );

        // Real-time balance immediately excludes the expired 150 Credits BEFORE scheduler runs
        expect(await h.creditService.getBalance(wsId)).toBe(0n);

        // Scheduler sweep writes immutable EXPIRE entry and marks grant EXPIRED
        const swept = await h.creditService.expireDueGrants(new Date());
        expect(swept).toBeGreaterThanOrEqual(1);

        // 4. Positive & negative manual adjustments (ADJUST) preserve invariants and idempotency
        const plusAdj = await h.creditService.adjust({
          workspaceId: wsId,
          delta: h.catalogService.toAtomic(120),
          idempotencyKey: "support_comp_1",
          description: "Support SLA credit",
        });
        expect(plusAdj.deduplicated).toBe(false);
        expect(plusAdj.transaction.type).toBe(
          BillingCreditTransactionType.ADJUST,
        );
        expect(plusAdj.balanceAfter).toBe(h.catalogService.toAtomic(120));

        const plusReplay = await h.creditService.adjust({
          workspaceId: wsId,
          delta: h.catalogService.toAtomic(120),
          idempotencyKey: "support_comp_1",
        });
        expect(plusReplay.deduplicated).toBe(true);
        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(120),
        );

        await expect(
          h.creditService.adjust({
            workspaceId: wsId,
            delta: -h.catalogService.toAtomic(200),
            idempotencyKey: "over_deduct_strict",
          }),
        ).rejects.toBeInstanceOf(BillingInsufficientCreditsError);

        const minusAdj = await h.creditService.adjust({
          workspaceId: wsId,
          delta: -h.catalogService.toAtomic(120),
          idempotencyKey: "manual_reclaim_1",
          description: "Reclaim duplicate manual credit",
        });
        expect(minusAdj.balanceAfter).toBe(0n);

        const wallet = await h.walletService.getOrCreateWallet(wsId);
        const allTxs = await h.txRepo.find({ workspace: wsId });
        const ledgerSum = allTxs.reduce((acc, tx) => acc + tx.delta, 0n);
        expect(wallet.creditBalance).toBe(0n);
        expect(ledgerSum).toBe(wallet.creditBalance);
      },
      { type: "test", moduleRef: h.moduleRef },
    );
  });

  it("orchestrates Waffo top-up + refund and Stripe subscription + cycle renewal end-to-end", async () => {
    const h = await createBillingHarness();

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, h.em);
        const wsId = h.workspaceA.id;

        // 1. Waffo Pancake 1-year Top-Up checkout -> webhook fulfillment -> partial consume -> refund reversal
        const { order: topUpOrder, session: topUpSession } =
          await h.checkoutService.createTopUpCheckout({
            workspaceId: wsId,
            itemKey: "pack_1000",
            driver: "waffo-pancake",
            customerEmail: "billing@alpha.test",
          });

        expect(topUpOrder.status).toBe(BillingOrderStatus.PENDING);
        expect(topUpSession.checkoutUrl).toContain("waffo-pancake.test");

        const paidAtIso = "2026-12-17T01:00:00.000Z";
        h.waffoDriver.nextWebhookEvents = [
          {
            kind: "payment.succeeded",
            externalEventId: "order.completed:PAY_99",
            occurredAt: paidAtIso,
            orderId: topUpOrder.id,
            workspaceId: wsId,
            externalPaymentId: "ORD_waffo_99",
            externalCustomerId: `ws_${wsId}`,
            customerEmail: "billing@alpha.test",
            amount: "1999",
            taxAmount: "199",
            currency: "USD",
            metadata: { workspaceId: wsId, orderId: topUpOrder.id },
          },
        ];

        const received = await h.webhookService.receiveWebhook(
          "waffo-pancake",
          Buffer.from("{}"),
          {},
        );
        expect(received.enqueued).toBe(1);
        for (const job of h.enqueuedJobs.splice(0)) {
          await h.webhookService.processEvent(job.driver, job.event);
        }

        const refreshedTopUp = await h.orderRepo.findOneOrFail({
          id: topUpOrder.id,
        });
        expect(refreshedTopUp.status).toBe(BillingOrderStatus.PAID);
        expect(refreshedTopUp.amount).toBe(1999n);

        const topUpGrant = await h.grantRepo.findOneOrFail({
          order: { id: topUpOrder.id },
        });
        // Verify 365-day (1-year) expiration on the top-up pack
        const expectedExpiry = new Date(
          new Date(paidAtIso).getTime() + 365 * 86_400_000,
        );
        expect(topUpGrant.expiresAt?.toISOString()).toBe(
          expectedExpiry.toISOString(),
        );
        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(1000),
        );

        // Consume 250 Credits, then process full refund -> remaining 750 Credits revoked
        await h.creditService.consume({
          workspaceId: wsId,
          amount: h.catalogService.toAtomic(250),
        });
        await h.webhookService.processEvent("waffo-pancake", {
          kind: "payment.refunded",
          externalEventId: "refund.succeeded:REF_99",
          occurredAt: "2026-12-18T00:00:00.000Z",
          orderId: topUpOrder.id,
          workspaceId: wsId,
          externalPaymentId: "ORD_waffo_99",
          refundedAmount: "1999",
          currency: "USD",
          isFullRefund: true,
          metadata: {},
        });

        await h.em.refresh(topUpGrant);
        expect(topUpGrant.status).toBe(BillingCreditGrantStatus.REVOKED);
        expect(topUpGrant.remainingAmount).toBe(0n);
        expect(await h.creditService.getBalance(wsId)).toBe(0n);

        // 2. Stripe Subscription checkout -> initial cycle Credits -> renewal cycle Credits -> cancel
        const { order: subOrder } =
          await h.checkoutService.createSubscriptionCheckout({
            workspaceId: wsId,
            itemKey: "pro_monthly",
            driver: "stripe",
          });

        const cycle1Start = "2026-12-17T00:00:00.000Z";
        const cycle1End = "2027-01-17T00:00:00.000Z";
        const subActivationEvent: NormalizedBillingEvent = {
          kind: "subscription.upserted",
          externalEventId: "evt_sub_act_1",
          occurredAt: cycle1Start,
          orderId: subOrder.id,
          workspaceId: wsId,
          planKey: "pro_monthly",
          grantCycleCredits: true,
          cycleKey: cycle1Start,
          payment: {
            externalPaymentId: "in_cycle_1",
            amount: "4900",
            currency: "USD",
          },
          subscription: {
            externalSubscriptionId: "sub_stripe_1",
            externalCustomerId: "cus_stripe_1",
            externalProductId: "price_pro_monthly",
            status: BillingSubscriptionStatus.ACTIVE,
            currentPeriodStart: cycle1Start,
            currentPeriodEnd: cycle1End,
          },
        };

        await h.webhookService.processEvent("stripe", subActivationEvent);
        // Replay identical cycle webhook -> idempotent, must NOT double-grant 500 Credits
        await h.webhookService.processEvent("stripe", subActivationEvent);

        expect(
          await h.subscriptionService.hasActivePlan(wsId, "pro_monthly"),
        ).toBe(true);
        expect(await h.subscriptionService.hasFeature(wsId, "ai_agent")).toBe(
          true,
        );
        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(500),
        );

        // Cycle 2 renewal grants another 500 Credits
        const cycle2Start = "2027-01-17T00:00:00.000Z";
        const cycle2End = "2027-02-17T00:00:00.000Z";
        await h.webhookService.processEvent("stripe", {
          ...subActivationEvent,
          externalEventId: "evt_sub_ren_2",
          occurredAt: cycle2Start,
          cycleKey: cycle2Start,
          subscription: {
            ...subActivationEvent.subscription,
            currentPeriodStart: cycle2Start,
            currentPeriodEnd: cycle2End,
          },
        });

        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(1000),
        );

        const canceled = await h.subscriptionService.cancelSubscription({
          workspaceId: wsId,
        });
        expect(canceled.cancelAtPeriodEnd).toBe(true);
        expect(h.stripeDriver.canceledIds).toContain("sub_stripe_1");

        const resumed = await h.subscriptionService.resumeSubscription({
          workspaceId: wsId,
        });
        expect(resumed.cancelAtPeriodEnd).toBe(false);
        expect(h.stripeDriver.resumedIds).toContain("sub_stripe_1");

        // Direct plan-change session (upgrade pro_monthly -> team_monthly) + webhook sync
        await expect(
          h.checkoutService.createPlanChangeSession({
            workspaceId: wsId,
            targetPlanKey: "pro_monthly",
          }),
        ).rejects.toBeInstanceOf(BadRequestException);

        const planChange = await h.checkoutService.createPlanChangeSession({
          workspaceId: wsId,
          targetPlanKey: "team_monthly",
          returnUrl: "https://app.example.com/settings/billing",
        });
        expect(planChange.targetPlanKey).toBe("team_monthly");
        expect(planChange.session.url).toContain(
          "sub_stripe_1/price_team_monthly",
        );

        await h.webhookService.processEvent("stripe", {
          kind: "subscription.upserted",
          externalEventId: "evt_sub_upgrade_1",
          occurredAt: "2027-01-20T00:00:00.000Z",
          workspaceId: wsId,
          grantCycleCredits: false,
          subscription: {
            externalSubscriptionId: "sub_stripe_1",
            externalCustomerId: "cus_stripe_1",
            externalProductId: "price_team_monthly",
            status: BillingSubscriptionStatus.ACTIVE,
            currentPeriodStart: cycle2Start,
            currentPeriodEnd: cycle2End,
          },
        });
        expect(
          await h.subscriptionService.hasActivePlan(wsId, "team_monthly"),
        ).toBe(true);
        expect(await h.subscriptionService.hasFeature(wsId, "sso")).toBe(true);

        // 3. Dynamic custom-amount Credits top-up on Waffo Pancake + lazy portal customer on Workspace B
        const { order: customOrder } =
          await h.checkoutService.createCustomTopUpCheckout({
            workspaceId: wsId,
            credits: 2500,
            driver: "waffo-pancake",
          });
        expect(customOrder.itemKey).toBe("$custom");
        expect(customOrder.amount).toBe(2500n);
        expect(customOrder.currency).toBe("USD");

        await h.webhookService.processEvent("waffo-pancake", {
          kind: "payment.succeeded",
          externalEventId: "order.completed:PAY_CUSTOM_1",
          occurredAt: "2027-01-20T00:00:00.000Z",
          orderId: customOrder.id,
          workspaceId: wsId,
          externalPaymentId: "ORD_waffo_custom_1",
          amount: "2500",
          currency: "USD",
          metadata: { workspaceId: wsId, orderId: customOrder.id },
        });
        expect(await h.creditService.getBalance(wsId)).toBe(
          h.catalogService.toAtomic(3500),
        );

        const lazyPortal = await h.checkoutService.createPortalSession({
          workspaceId: h.workspaceB.id,
          driver: "stripe",
        });
        expect(lazyPortal.portalUrl).toContain(
          `cus_portal_stripe_${h.workspaceB.id}`,
        );
      },
      { type: "test", moduleRef: h.moduleRef },
    );
  });

  it("enforces PostgreSQL Row-Level Security across workspaces and prevents ledger mutation/deletion", async () => {
    const h = await createBillingHarness();

    let wsATxId = "";
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, h.em);
        await h.creditService.grant({
          workspaceId: h.workspaceA.id,
          amount: 1_000_000n,
          source: BillingCreditGrantSource.BONUS,
          idempotencyKey: `rls:a:${h.workspaceA.id}`,
        });
        await h.creditService.grant({
          workspaceId: h.workspaceB.id,
          amount: 2_000_000n,
          source: BillingCreditGrantSource.BONUS,
          idempotencyKey: `rls:b:${h.workspaceB.id}`,
        });
        const txA = await h.txRepo.findOneOrFail({
          workspace: h.workspaceA.id,
        });
        wsATxId = txA.id;
      },
      { type: "test", moduleRef: h.moduleRef },
    );

    // 1. Anonymous role sees zero rows
    const anonEm = orm.em.fork({
      session: {
        role: "anonymous",
        variables: {
          "app.auth.user.id": "",
          "app.auth.workspace.id": "",
          "app.auth.workspace_member.id": "",
          "app.selected.workspace.id": "",
        },
      },
    });
    expect(await anonEm.find(BillingWallet, {})).toHaveLength(0);
    expect(await anonEm.find(BillingCreditTransaction, {})).toHaveLength(0);

    // 2. Authenticated Workspace A session sees ONLY Workspace A records and cannot mutate ledger or delete wallet
    const wsAEm = orm.em.fork({
      session: {
        role: "authenticated",
        variables: {
          "app.auth.user.id": "",
          "app.auth.workspace.id": h.workspaceA.id,
          "app.auth.workspace_member.id": "",
          "app.selected.workspace.id": h.workspaceA.id,
        },
      },
    });

    const visibleWallets = await wsAEm.find(BillingWallet, {});
    expect(visibleWallets).toHaveLength(1);
    expect(visibleWallets[0].workspace.id).toBe(h.workspaceA.id);

    const crossReadB = await wsAEm.find(BillingCreditTransaction, {
      workspace: h.workspaceB.id,
    });
    expect(crossReadB).toHaveLength(0);

    // Restrictive RLS policy prevents UPDATE and DELETE on immutable BillingCreditTransaction
    const updatedRows = await wsAEm.nativeUpdate(
      BillingCreditTransaction,
      { id: wsATxId },
      { description: "tampered" },
    );
    expect(updatedRows).toBe(0);

    const deletedTxRows = await wsAEm.nativeDelete(BillingCreditTransaction, {
      id: wsATxId,
    });
    expect(deletedTxRows).toBe(0);

    // Restrictive RLS policy prevents DELETE on BillingWallet
    const deletedWalletRows = await wsAEm.nativeDelete(BillingWallet, {
      id: visibleWallets[0].id,
    });
    expect(deletedWalletRows).toBe(0);

    // Verify original transaction remains untouched
    const verifyTx = await h.em
      .fork()
      .findOneOrFail(BillingCreditTransaction, { id: wsATxId });
    expect(verifyTx.description).toBeNull();
    expect(verifyTx.type).toBe(BillingCreditTransactionType.GRANT);
  });

  it("covers catalog/checkout validation guards, partial refunds, unmatched webhooks, processor, and scheduler", async () => {
    const h = await createBillingHarness();
    const scheduler = moduleRef.get(BillingCreditExpirationScheduler);
    const processor = moduleRef.get(ProcessBillingWebhookProcessor);

    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, h.em);
        const wsId = h.workspaceA.id;

        expect(() => h.catalogService.getPlanOrThrow("missing_plan")).toThrow(
          /Unknown billing subscription plan/,
        );
        expect(() =>
          h.catalogService.getTopUpPackOrThrow("missing_pack"),
        ).toThrow(/Unknown billing top-up pack/);
        expect(() => h.catalogService.quoteCustomTopUpOrThrow(0)).toThrow(
          BadRequestException,
        );
        expect(() => h.catalogService.quoteCustomTopUpOrThrow(50)).toThrow(
          /between/,
        );
        expect(() => h.catalogService.quoteCustomTopUpOrThrow(150)).toThrow(
          /multiple/,
        );

        // Credit service input validation & priority defaults
        await expect(h.creditService.check(wsId, -1n)).rejects.toThrow(
          BadRequestException,
        );
        expect(await h.creditService.check(wsId, 0n)).toBe(false);
        await expect(
          h.creditService.assertSufficientCredits(wsId, 10n),
        ).rejects.toBeInstanceOf(BillingInsufficientCreditsError);
        await expect(
          h.creditService.grant({
            workspaceId: wsId,
            amount: 0n,
            source: BillingCreditGrantSource.BONUS,
            idempotencyKey: "zero_grant",
          }),
        ).rejects.toThrow(BadRequestException);
        await expect(
          h.creditService.grant({
            workspaceId: wsId,
            amount: 10n,
            source: BillingCreditGrantSource.BONUS,
            idempotencyKey: "   ",
          }),
        ).rejects.toThrow(BadRequestException);
        await expect(
          h.creditService.consume({ workspaceId: wsId, amount: 0n }),
        ).rejects.toThrow(BadRequestException);

        const bonusGrant = await h.creditService.grant({
          workspaceId: wsId,
          amount: 100n,
          source: BillingCreditGrantSource.BONUS,
          idempotencyKey: "default_prio_bonus",
        });
        expect(bonusGrant.priority).toBe(BILLING_GRANT_PRIORITY.BONUS);
        expect(await h.creditService.check(wsId, 0n)).toBe(true);
        expect(await h.creditService.check(wsId, 50n)).toBe(true);

        // Custom top-up explicit atomic override & validation errors
        await expect(
          h.checkoutService.createCustomTopUpCheckout({
            workspaceId: wsId,
            driver: "stripe",
            credits: 100,
            amount: 0n,
            currency: "USD",
          }),
        ).rejects.toThrow(BadRequestException);
        await expect(
          h.checkoutService.createCustomTopUpCheckout({
            workspaceId: wsId,
            driver: "stripe",
            credits: 0,
            creditsIsAtomic: true,
            amount: 500n,
            currency: "USD",
          }),
        ).rejects.toThrow(BadRequestException);
        const explicitCustom =
          await h.checkoutService.createCustomTopUpCheckout({
            workspaceId: wsId,
            driver: "stripe",
            credits: 2_000_000n,
            creditsIsAtomic: true,
            amount: 500n,
            currency: "USD",
            expiresInDays: 90,
            priority: 25,
          });
        expect(explicitCustom.order.amount).toBe(500n);

        await expect(
          h.checkoutService.createPlanChangeSession({
            workspaceId: wsId,
            targetPlanKey: "team_monthly",
          }),
        ).rejects.toThrow(/No active workspace subscription/);

        await expect(
          h.subscriptionService.cancelSubscription({ workspaceId: wsId }),
        ).rejects.toThrow(/No active workspace subscription/);

        await expect(
          h.subscriptionService.resumeSubscription({ workspaceId: wsId }),
        ).rejects.toThrow(/No active workspace subscription/);

        // Partial refund marks order PARTIALLY_REFUNDED without revoking entire grant
        const { order } = await h.checkoutService.createTopUpCheckout({
          workspaceId: wsId,
          itemKey: "pack_1000",
          driver: "stripe",
          promotionCode: "LAUNCH50",
        });

        await processor.process({
          data: {
            driver: "stripe",
            event: {
              kind: "payment.succeeded",
              externalEventId: "evt_proc_1",
              occurredAt: "2026-12-24T00:00:00.000Z",
              externalSessionId: order.externalSessionId ?? undefined,
              externalPaymentId: "pi_partial_1",
              amount: "1000",
              currency: "USD",
              metadata: {},
            },
          },
        } as Parameters<ProcessBillingWebhookProcessor["process"]>[0]);

        await processor.process({
          data: {
            driver: "stripe",
            event: {
              kind: "payment.refunded",
              externalEventId: "evt_proc_partial_ref",
              occurredAt: "2026-12-24T01:00:00.000Z",
              externalPaymentId: "pi_partial_1",
              refundedAmount: "200",
              currency: "USD",
              isFullRefund: false,
              metadata: {},
            },
          },
        } as Parameters<ProcessBillingWebhookProcessor["process"]>[0]);

        const refreshedOrder = await h.orderRepo.findOneOrFail({
          id: order.id,
        });
        expect(refreshedOrder.status).toBe(
          BillingOrderStatus.PARTIALLY_REFUNDED,
        );

        // Unmatched payment/refund/subscription webhooks safely return null without throwing
        await expect(
          h.checkoutService.applyPaymentSucceeded("stripe", {
            kind: "payment.succeeded",
            externalEventId: "evt_unmatched_pay",
            occurredAt: "2026-12-24T01:00:00.000Z",
            externalPaymentId: "pi_unknown",
            metadata: {},
          }),
        ).resolves.toBeNull();
        await expect(
          h.checkoutService.applyPaymentRefunded("stripe", {
            kind: "payment.refunded",
            externalEventId: "evt_unmatched_ref",
            occurredAt: "2026-12-24T01:00:00.000Z",
            externalPaymentId: "pi_unknown",
            isFullRefund: true,
            metadata: {},
          }),
        ).resolves.toBeNull();
        await expect(
          h.subscriptionService.applySubscriptionUpserted("stripe", {
            kind: "subscription.upserted",
            externalEventId: "evt_unmatched_sub",
            occurredAt: "2026-12-24T01:00:00.000Z",
            grantCycleCredits: false,
            subscription: {
              externalSubscriptionId: "sub_unknown",
              status: BillingSubscriptionStatus.ACTIVE,
            },
          }),
        ).resolves.toBeNull();

        await scheduler.expireDueCreditGrants();

        // Subscription immediate cancel + terminated plan-change / resume guards
        const sub = await h.subscriptionService.applySubscriptionUpserted(
          "stripe",
          {
            kind: "subscription.upserted",
            externalEventId: "evt_guard_sub_1",
            occurredAt: "2026-12-24T02:00:00.000Z",
            workspaceId: wsId,
            planKey: "pro_monthly",
            grantCycleCredits: false,
            subscription: {
              externalSubscriptionId: "sub_guard_1",
              externalProductId: "price_pro_monthly",
              status: BillingSubscriptionStatus.ACTIVE,
            },
          },
        );
        if (!sub) {
          throw new Error("Expected synchronized subscription");
        }
        // No-op resume when cancelAtPeriodEnd is already false
        const unchanged = await h.subscriptionService.resumeSubscription({
          workspaceId: wsId,
          subscriptionId: sub.id,
        });
        expect(unchanged.cancelAtPeriodEnd).toBe(false);

        // Same-plan guard on createPlanChangeSession
        await expect(
          h.checkoutService.createPlanChangeSession({
            workspaceId: wsId,
            subscriptionId: sub.id,
            targetPlanKey: "pro_monthly",
          }),
        ).rejects.toThrow(/already on plan/);

        // Immediate cancel transitions status to CANCELED and blocks resume / plan change
        const canceled = await h.subscriptionService.cancelSubscription({
          workspaceId: wsId,
          subscriptionId: sub.id,
          immediate: true,
        });
        expect(canceled.status).toBe(BillingSubscriptionStatus.CANCELED);
        await expect(
          h.subscriptionService.resumeSubscription({
            workspaceId: wsId,
            subscriptionId: sub.id,
          }),
        ).rejects.toThrow(/cannot be resumed/);
        await expect(
          h.checkoutService.createPlanChangeSession({
            workspaceId: wsId,
            subscriptionId: sub.id,
            targetPlanKey: "team_monthly",
          }),
        ).rejects.toThrow(/cannot change plans/);
      },
      { type: "test", moduleRef: h.moduleRef },
    );
  });
});
