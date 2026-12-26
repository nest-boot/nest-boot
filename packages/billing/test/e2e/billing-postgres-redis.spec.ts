import { randomUUID } from "node:crypto";

import { EntityManager } from "@mikro-orm/core";
import { MikroORM, PostgreSqlDriver } from "@mikro-orm/postgresql";
import { AuthModule, Workspace } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { LoggerModule } from "@nest-boot/logger";
import { QueueManager, QueueModule } from "@nest-boot/queue";
import { RedisModule } from "@nest-boot/redis";
import { RequestContext } from "@nest-boot/request-context";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test, type TestingModule } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  BillingCatalogService,
  BillingCheckoutService,
  BillingCreditGrantSource,
  BillingCreditService,
  BillingDriver,
  BillingInsufficientCreditsError,
  BillingModule,
  BillingOrderRepository,
  BillingOrderStatus,
  BillingWebhookService,
  type CreateCheckoutSessionParams,
  type NormalizedBillingEvent,
} from "../../src/index.js";

const hasExternalServices = Boolean(
  process.env.DATABASE_URL && process.env.REDIS_URL,
);

@Injectable()
class LiveQueueStripeDriver extends BillingDriver {
  readonly name = "stripe";

  readonly capabilities = {
    subscription: true,
    oneTimePayment: true,
    customAmountPayment: true,
    customerPortal: false,
    planChangeSession: false,
    apiCancelSubscription: false,
    apiResumeSubscription: false,
    fetchSubscription: false,
  };

  nextEvents: NormalizedBillingEvent[] = [];

  async createCheckoutSession(params: CreateCheckoutSessionParams) {
    return await Promise.resolve({
      externalSessionId: `cs_pg_${params.orderId}`,
      checkoutUrl: `https://checkout.stripe.test/${params.orderId}`,
    });
  }

  async parseWebhook() {
    return await Promise.resolve(this.nextEvents);
  }
}

describe.skipIf(!hasExternalServices)(
  "Billing Real PostgreSQL Row-Lock Concurrency & BullMQ Redis Queue E2E",
  () => {
    const dbName = `billing_e2e_${randomUUID().replaceAll("-", "")}`;
    let adminOrm: MikroORM | undefined;
    let moduleRef: TestingModule | undefined;
    let orm: MikroORM;

    /**
     * Returns the initialized `TestingModule` or throws if uninitialized.
     * @returns Active `TestingModule`.
     */
    function getModuleRef(): TestingModule {
      if (!moduleRef) {
        throw new Error(
          "Expected PostgreSQL/Redis TestingModule to be initialized.",
        );
      }
      return moduleRef;
    }

    beforeAll(async () => {
      const baseUrl = process.env.DATABASE_URL ?? "";
      adminOrm = await MikroORM.init({
        driver: PostgreSqlDriver,
        clientUrl: baseUrl,
        entities: [Workspace],
      });
      await adminOrm.em.execute(`do $$ begin
        create role authenticated nologin noinherit;
      exception when duplicate_object or unique_violation then null;
      end $$`);
      await adminOrm.em.execute(`do $$ begin
        create role anonymous nologin noinherit;
      exception when duplicate_object or unique_violation then null;
      end $$`);
      await adminOrm.em.execute(`create database "${dbName}"`);

      const isolatedDbUrl = new URL(baseUrl);
      isolatedDbUrl.pathname = `/${dbName}`;

      const compiled = await Test.createTestingModule({
        imports: [
          LoggerModule.forRoot(),
          RedisModule.forRoot({
            healthCheck: false,
          }),
          QueueModule.forRoot({
            prefix: `billing-e2e-${randomUUID().slice(0, 8)}`,
          }),
          DatabaseModule.forRoot({
            driver: PostgreSqlDriver,
            clientUrl: isolatedDbUrl.toString(),
            healthCheck: false,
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
            catalog: {
              topUpPacks: [
                {
                  key: "pack_500",
                  name: "500 Credits",
                  credits: 500,
                  expiresInDays: 365,
                  providers: {
                    stripe: { productId: "price_pack_500" },
                  },
                },
              ],
            },
          }),
        ],
        providers: [LiveQueueStripeDriver],
      })
        .overrideProvider(ScheduleRegistry)
        .useValue({ get: () => undefined })
        .compile();

      try {
        await compiled.init();
        orm = compiled.get(MikroORM);
        await orm.schema.create();
        await compiled.get(QueueManager).start();
        moduleRef = compiled;
      } catch (error) {
        await compiled.close();
        throw error;
      }
    });

    afterAll(async () => {
      try {
        await moduleRef?.close();
      } finally {
        if (adminOrm) {
          try {
            await adminOrm.em.execute(
              `drop database if exists "${dbName}" with (force)`,
            );
          } finally {
            await adminOrm.close();
          }
        }
      }
    });

    it("serializes concurrent strict deductions with PostgreSQL PESSIMISTIC_WRITE row locks", async () => {
      const seedEm = orm.em.fork();
      const ws = seedEm.create(Workspace, {
        name: "Concurrent Workspace",
        slug: `conc-${randomUUID().slice(0, 8)}`,
      });
      await seedEm.flush();

      const host = getModuleRef();
      const catalog = host.get(BillingCatalogService);
      const creditService = host.get(BillingCreditService);
      const nestModuleRef = host.get(ModuleRef);

      await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, orm.em.fork());
          await creditService.grant({
            workspaceId: ws.id,
            amount: catalog.toAtomic(100),
            source: BillingCreditGrantSource.TOP_UP,
            idempotencyKey: `pg_conc_seed:${ws.id}`,
          });
        },
        { type: "test", moduleRef: nestModuleRef },
      );

      // Fire 10 parallel strict deductions of 30 Credits against a 100-Credit wallet:
      // Exactly 3 must succeed (90 Credits spent) and 7 must reject with BillingInsufficientCreditsError.
      const outcomes = await Promise.allSettled(
        Array.from({ length: 10 }, (_, idx) =>
          RequestContext.run(
            async () => {
              RequestContext.set(EntityManager, orm.em.fork());
              return await creditService.consume({
                workspaceId: ws.id,
                amount: catalog.toAtomic(30),
                allowOverdraft: false,
                idempotencyKey: `conc_req_${String(idx)}`,
              });
            },
            { type: "test", moduleRef: nestModuleRef },
          ),
        ),
      );

      const succeeded = outcomes.filter((o) => o.status === "fulfilled");
      const rejected = outcomes.filter((o) => o.status === "rejected");

      expect(succeeded).toHaveLength(3);
      expect(rejected).toHaveLength(7);
      for (const failure of rejected) {
        expect(failure.reason).toBeInstanceOf(BillingInsufficientCreditsError);
      }

      const finalBalance = await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, orm.em.fork());
          return await creditService.getBalance(ws.id);
        },
        { type: "test", moduleRef: nestModuleRef },
      );
      expect(finalBalance).toBe(catalog.toAtomic(10));
    });

    it("processes enqueued webhook events asynchronously through live BullMQ Redis workers", async () => {
      const seedEm = orm.em.fork();
      const ws = seedEm.create(Workspace, {
        name: "BullMQ Workspace",
        slug: `bull-${randomUUID().slice(0, 8)}`,
      });
      await seedEm.flush();

      const host = getModuleRef();
      const checkoutService = host.get(BillingCheckoutService);
      const webhookService = host.get(BillingWebhookService);
      const creditService = host.get(BillingCreditService);
      const catalog = host.get(BillingCatalogService);
      const orderRepo = host.get(BillingOrderRepository);
      const driver = host.get(LiveQueueStripeDriver);
      const nestModuleRef = host.get(ModuleRef);

      const { order } = await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, orm.em.fork());
          return await checkoutService.createTopUpCheckout({
            workspaceId: ws.id,
            itemKey: "pack_500",
          });
        },
        { type: "test", moduleRef: nestModuleRef },
      );

      driver.nextEvents = [
        {
          kind: "payment.succeeded",
          externalEventId: `evt_live_bull_${order.id}`,
          occurredAt: "2026-12-22T00:00:00.000Z",
          orderId: order.id,
          workspaceId: ws.id,
          externalPaymentId: `pi_live_${order.id}`,
          amount: "1000",
          currency: "USD",
          metadata: { workspaceId: ws.id, orderId: order.id },
        },
      ];

      await webhookService.receiveWebhook("stripe", Buffer.from("{}"), {});

      // Await asynchronous BullMQ worker fulfillment
      await vi.waitFor(
        async () => {
          const refreshed = await orderRepo
            .withManager(orm.em.fork())
            .findOneOrFail({ id: order.id });
          expect(refreshed.status).toBe(BillingOrderStatus.PAID);
        },
        { timeout: 10_000, interval: 100 },
      );

      const balance = await RequestContext.run(
        async () => {
          RequestContext.set(EntityManager, orm.em.fork());
          return await creditService.getBalance(ws.id);
        },
        { type: "test", moduleRef: nestModuleRef },
      );
      expect(balance).toBe(catalog.toAtomic(500));
    });
  },
);
