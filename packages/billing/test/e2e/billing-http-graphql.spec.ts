import { MikroORM, PgliteDriver } from "@mikro-orm/pglite";
import { AuthModule, User, WorkspaceMember } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLModule } from "@nest-boot/graphql";
import { LoggerModule } from "@nest-boot/logger";
import { QueueManager } from "@nest-boot/queue";
import { ScheduleRegistry } from "@nest-boot/schedule";
import { ValidatorModule } from "@nest-boot/validator";
import { Injectable } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  BillingCreditGrant,
  BillingCreditTransaction,
  BillingDriver,
  BillingModule,
  BillingOrder,
  BillingSubscription,
  BillingSubscriptionStatus,
  BillingWallet,
  BillingWebhookService,
  BillingWebhookSignatureError,
  type CancelSubscriptionParams,
  type CreateCheckoutSessionParams,
  type CreatePlanChangeSessionParams,
  type CreatePortalSessionParams,
  type NormalizedBillingEvent,
  ProcessBillingWebhookJob,
  type ResumeSubscriptionParams,
} from "../../src/index.js";

@Injectable()
class E2eStripeDriver extends BillingDriver {
  readonly name = "stripe";

  readonly capabilities = {
    subscription: true,
    oneTimePayment: true,
    customAmountPayment: true,
    customerPortal: true,
    planChangeSession: true,
    apiCancelSubscription: true,
    apiResumeSubscription: true,
    fetchSubscription: false,
  };

  readonly canceledIds: string[] = [];
  readonly resumedIds: string[] = [];
  nextEvents: NormalizedBillingEvent[] = [];

  async createCheckoutSession(params: CreateCheckoutSessionParams) {
    return await Promise.resolve({
      externalSessionId: `cs_e2e_${params.orderId}`,
      checkoutUrl: `https://checkout.stripe.test/${params.orderId}`,
      externalCustomerId:
        params.externalCustomerId ?? `cus_e2e_${params.workspaceId}`,
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });
  }

  override async createPortalSession(params: CreatePortalSessionParams) {
    const externalCustomerId =
      params.externalCustomerId ?? `cus_lazy_${params.workspaceId}`;
    return await Promise.resolve({
      portalUrl: `https://billing.stripe.test/portal/${externalCustomerId}`,
      externalCustomerId,
    });
  }

  override async createPlanChangeSession(
    params: CreatePlanChangeSessionParams,
  ) {
    return await Promise.resolve({
      externalSessionId: `bps_e2e_${params.targetPlanKey}`,
      url: `https://billing.stripe.test/plan-change/${params.externalSubscriptionId}/${params.targetExternalProductId}`,
      externalCustomerId:
        params.externalCustomerId ?? `cus_e2e_${params.workspaceId}`,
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

  parseWebhook(
    rawBody: Buffer,
    headers: Readonly<Record<string, string | string[] | undefined>>,
  ): Promise<NormalizedBillingEvent[]> {
    if (headers["x-test-signature"] !== "valid-sig") {
      return Promise.reject(
        new BillingWebhookSignatureError(this.name, "Invalid test signature."),
      );
    }
    const parsed = JSON.parse(rawBody.toString("utf8")) as {
      overrideEvents?: NormalizedBillingEvent[];
    };
    return Promise.resolve(parsed.overrideEvents ?? this.nextEvents);
  }
}

describe("Billing HTTP Webhook & GraphQL CASL E2E", () => {
  let app: NestExpressApplication | undefined;
  let orm: MikroORM;
  let driver: E2eStripeDriver;
  let webhookService: BillingWebhookService;
  const enqueued: { driver: string; event: NormalizedBillingEvent }[] = [];

  /**
   * Returns the initialized Nest Express application or throws if uninitialized.
   * @returns Active `NestExpressApplication`.
   */
  function getApp(): NestExpressApplication {
    if (!app) {
      throw new Error("Expected E2E NestExpressApplication to be initialized.");
    }
    return app;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot(),
        ValidatorModule.forRoot(),
        DatabaseModule.forRoot({
          driver: PgliteDriver,
          dbName: "memory://",
        }),
        AuthModule.forRoot({
          baseURL: "http://localhost",
          emailAndPassword: { requireEmailVerification: false },
          features: {
            workspace: {
              enabled: true,
              permissions: ["billing:read", "billing:write"] as const,
              roles: {
                owner: ["billing:read", "billing:write"],
                member: ["billing:read"],
              },
            },
          },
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
        GraphQLModule.forRoot({
          autoSchemaFile: true,
          graphiql: false,
        }),
        BillingModule.forRoot({
          webhookController: {
            maxBodyBytes: 2048,
          },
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
                description: "Team workspace plan",
                includedCredits: 500,
                trialDays: 14,
                features: ["ai_chat"],
                providers: {
                  stripe: { productId: "price_pro_monthly" },
                },
              },
              {
                key: "team_monthly",
                name: "Team Monthly",
                description: "Scale workspace plan",
                includedCredits: 2500,
                features: ["ai_chat", "sso"],
                providers: {
                  stripe: { productId: "price_team_monthly" },
                },
              },
            ],
            topUpPacks: [
              {
                key: "pack_1000",
                name: "1,000 Credits",
                credits: 1000,
                expiresInDays: 365,
                providers: {
                  stripe: { productId: "price_pack_1000" },
                },
              },
            ],
            customTopUp: {
              currency: "USD",
              unitAmount: 100,
              creditsPerUnit: 100,
              minCredits: 100,
              maxCredits: 50_000,
            },
          },
        }),
      ],
      providers: [E2eStripeDriver],
    })
      .overrideProvider(QueueManager)
      .useValue({ getQueues: () => [], waitForStop: () => Promise.resolve() })
      .overrideProvider(ScheduleRegistry)
      .useValue({ get: () => undefined })
      .compile();

    try {
      const expressApp =
        moduleRef.createNestApplication<NestExpressApplication>({
          rawBody: true,
          logger: false,
        });
      await expressApp.init();

      vi.spyOn(
        expressApp.get(ProcessBillingWebhookJob),
        "enqueue",
      ).mockImplementation(
        async (driverName: string, event: NormalizedBillingEvent) => {
          enqueued.push({ driver: driverName, event });
          await Promise.resolve();
        },
      );

      orm = expressApp.get(MikroORM);
      driver = expressApp.get(E2eStripeDriver);
      webhookService = expressApp.get(BillingWebhookService);

      await orm.em.execute("create role authenticated nologin noinherit");
      await orm.em.execute("create role anonymous nologin noinherit");
      await orm.em.execute("grant authenticated, anonymous to current_user");
      await orm.em.execute(
        "grant usage on schema public to authenticated, anonymous",
      );
      await orm.em.execute(
        "alter default privileges in schema public grant all on tables to authenticated, anonymous",
      );
      await orm.em.execute(
        "alter default privileges in schema public grant all on sequences to authenticated, anonymous",
      );
      await orm.schema.create();
      app = expressApp;
    } catch (error) {
      await (app ?? moduleRef).close();
      throw error;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  /**
   * Registers a new Better Auth user over HTTP and extracts session cookies.
   * @param email - User email address.
   * @param name - User display name.
   * @returns Session `Set-Cookie` header strings.
   */
  async function signUpUser(email: string, name: string): Promise<string[]> {
    const res = await request(getApp().getHttpServer())
      .post("/api/auth/sign-up/email")
      .send({
        email,
        password: "Password123!",
        name,
      })
      .expect(200);
    const setCookie = res.headers["set-cookie"];
    return Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  }

  /**
   * Sends a GraphQL operation over HTTP with optional session cookies and `x-workspace` header.
   * @param query - GraphQL operation document.
   * @param variables - GraphQL variables map.
   * @param options - Optional cookies and workspace ID header.
   * @param options.cookies - Session cookie strings.
   * @param options.workspaceId - Target workspace ID.
   * @returns Supertest HTTP response.
   */
  async function gql(
    query: string,
    variables: Record<string, unknown> = {},
    options: { cookies?: string[]; workspaceId?: string } = {},
  ) {
    const req = request(getApp().getHttpServer()).post("/graphql");
    if (options.cookies && options.cookies.length > 0) {
      req.set("Cookie", options.cookies);
    }
    if (options.workspaceId) {
      req.set("x-workspace", options.workspaceId);
    }
    return await req.send({ query, variables });
  }

  it("validates HTTP webhook signatures, unknown drivers, and 413 payload byte caps", async () => {
    // 1. Invalid signature -> 401
    await request(getApp().getHttpServer())
      .post("/billing/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("x-test-signature", "forged")
      .send("{}")
      .expect(401);

    // 2. Unknown driver -> 404
    await request(getApp().getHttpServer())
      .post("/billing/webhooks/unknown-gateway")
      .set("Content-Type", "application/json")
      .send("{}")
      .expect(404);

    // 3. Oversized payload (> 2048 bytes configured maxBodyBytes) -> 413
    const oversized = JSON.stringify({ pad: "x".repeat(3000) });
    await request(getApp().getHttpServer())
      .post("/billing/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("x-test-signature", "valid-sig")
      .send(oversized)
      .expect(413);
  });

  it("executes full GraphQL catalog, checkout, webhook fulfillment, cancel/resume, and CASL 403 checks", async () => {
    const ownerCookies = await signUpUser("owner@billing.test", "Owner");
    const readerCookies = await signUpUser("reader@billing.test", "Reader");

    // Create workspace as owner
    const createWsRes = await gql(
      `mutation CreateWs($input: WorkspaceCreateInput!) {
        workspaceCreate(input: $input) { id }
      }`,
      { input: { name: "Acme Billing", slug: "acme-billing" } },
      { cookies: ownerCookies },
    );
    expect(createWsRes.body.errors).toBeUndefined();
    const workspaceId = createWsRes.body.data.workspaceCreate.id as string;

    // Query catalog + initial zero-balance wallet
    const catalogRes = await gql(
      `query BillingOverview {
        billingPlans {
          key
          name
          formattedIncludedCredits
          trialDays
          features
          drivers
        }
        billingTopUpPacks {
          key
          name
          formattedCredits
          expiresInDays
          drivers
        }
        billingWallet {
          creditBalance
          availableBalance
          formattedAvailableBalance
          creditCode
          creditScale
        }
      }`,
      {},
      { cookies: ownerCookies, workspaceId },
    );
    expect(catalogRes.body.errors).toBeUndefined();
    expect(catalogRes.body.data.billingPlans).toEqual([
      {
        key: "pro_monthly",
        name: "Pro Monthly",
        formattedIncludedCredits: "500",
        trialDays: 14,
        features: ["ai_chat"],
        drivers: ["stripe"],
      },
      {
        key: "team_monthly",
        name: "Team Monthly",
        formattedIncludedCredits: "2500",
        trialDays: null,
        features: ["ai_chat", "sso"],
        drivers: ["stripe"],
      },
    ]);
    expect(catalogRes.body.data.billingTopUpPacks).toEqual([
      {
        key: "pack_1000",
        name: "1,000 Credits",
        formattedCredits: "1000",
        expiresInDays: 365,
        drivers: ["stripe"],
      },
    ]);
    expect(catalogRes.body.data.billingWallet).toMatchObject({
      creditBalance: "0",
      availableBalance: "0",
      formattedAvailableBalance: "0",
      creditCode: "credits",
      creditScale: 6,
    });

    // Portal works even BEFORE the workspace's first checkout (lazy customer provisioning parity)
    const prePurchasePortal = await gql(
      `mutation PrePortal {
        billingPortalSessionCreate { portalUrl }
      }`,
      {},
      { cookies: ownerCookies, workspaceId },
    );
    expect(prePurchasePortal.body.errors).toBeUndefined();
    expect(
      prePurchasePortal.body.data.billingPortalSessionCreate.portalUrl,
    ).toContain(`cus_lazy_${workspaceId}`);

    // Dynamic custom-amount Credits top-up via resource-first mutation
    const customTopUpRes = await gql(
      `mutation CustomTopUp($input: BillingCustomTopUpCheckoutCreateInput!) {
        billingCustomTopUpCheckoutCreate(input: $input) {
          checkoutUrl
          order { id itemKey amount currency }
        }
      }`,
      { input: { credits: 300 } },
      { cookies: ownerCookies, workspaceId },
    );
    expect(customTopUpRes.body.errors).toBeUndefined();
    expect(
      customTopUpRes.body.data.billingCustomTopUpCheckoutCreate.order,
    ).toMatchObject({
      itemKey: "$custom",
      amount: "300",
      currency: "USD",
    });

    // Top-up checkout via resource-first mutation
    const topUpRes = await gql(
      `mutation StartTopUp($input: BillingCheckoutSessionCreateInput!) {
        billingTopUpCheckoutCreate(input: $input) {
          externalSessionId
          checkoutUrl
          order { id status itemKey }
        }
      }`,
      { input: { itemKey: "pack_1000" } },
      { cookies: ownerCookies, workspaceId },
    );
    expect(topUpRes.body.errors).toBeUndefined();
    const topUpOrderId = topUpRes.body.data.billingTopUpCheckoutCreate.order
      .id as string;

    // Deliver signed HTTP webhook for top-up completion
    const webhookRes = await request(getApp().getHttpServer())
      .post("/billing/webhooks/stripe")
      .set("Content-Type", "application/json")
      .set("x-test-signature", "valid-sig")
      .send(
        JSON.stringify({
          overrideEvents: [
            {
              kind: "payment.succeeded",
              externalEventId: "evt_http_topup_1",
              occurredAt: "2026-12-22T00:00:00.000Z",
              orderId: topUpOrderId,
              workspaceId,
              externalPaymentId: "pi_http_1",
              externalCustomerId: "cus_http_1",
              amount: "2000",
              currency: "USD",
              metadata: { workspaceId, orderId: topUpOrderId },
            },
          ],
        }),
      )
      .expect(200);
    expect(webhookRes.body).toEqual({ received: true, enqueued: 1 });

    for (const job of enqueued.splice(0)) {
      await webhookService.processEvent(job.driver, job.event);
    }

    // Subscription checkout -> webhook activation -> portal -> cancel -> resume
    const subCheckoutRes = await gql(
      `mutation StartSub($input: BillingCheckoutSessionCreateInput!) {
        billingSubscriptionCheckoutCreate(input: $input) {
          checkoutUrl
          order { id }
        }
      }`,
      { input: { itemKey: "pro_monthly" } },
      { cookies: ownerCookies, workspaceId },
    );
    expect(subCheckoutRes.body.errors).toBeUndefined();
    const subOrderId = subCheckoutRes.body.data
      .billingSubscriptionCheckoutCreate.order.id as string;

    await webhookService.processEvent("stripe", {
      kind: "subscription.upserted",
      externalEventId: "evt_http_sub_1",
      occurredAt: "2026-12-22T00:05:00.000Z",
      orderId: subOrderId,
      workspaceId,
      planKey: "pro_monthly",
      grantCycleCredits: true,
      cycleKey: "2026-12-22T00:00:00.000Z",
      subscription: {
        externalSubscriptionId: "sub_http_1",
        externalCustomerId: "cus_http_1",
        externalProductId: "price_pro_monthly",
        status: BillingSubscriptionStatus.ACTIVE,
        currentPeriodStart: "2026-12-22T00:00:00.000Z",
        currentPeriodEnd: "2027-01-22T00:00:00.000Z",
      },
    });

    // Wallet now holds 1000 (top-up) + 500 (cycle) = 1500 Credits
    const postFulfillRes = await gql(
      `query PostFulfill {
        billingWallet { formattedAvailableBalance }
        activeBillingSubscription {
          id
          planKey
          status
          cancelAtPeriodEnd
          creditGrants(first: 5) {
            edges {
              node {
                source
                creditTransactions(first: 5) { edges { node { type } } }
                creditTransactionsCount { count }
              }
            }
          }
          creditGrantsCount { count }
          creditTransactions(first: 5) { edges { node { type } } }
          creditTransactionsCount { count }
        }
        billingSubscriptionsCount { count }
        billingOrders(first: 10) {
          edges {
            node {
              id
              status
              creditGrants(first: 5) { edges { node { source } } }
              creditGrantsCount { count }
              creditTransactions(first: 5) { edges { node { type } } }
              creditTransactionsCount { count }
            }
          }
        }
        billingOrdersCount { count }
        billingCreditGrants(first: 10) { edges { node { source status } } }
        billingCreditGrantsCount { count }
        billingCreditTransactions(first: 10) { edges { node { type delta } } }
        billingCreditTransactionsCount { count }
      }`,
      {},
      { cookies: ownerCookies, workspaceId },
    );
    expect(postFulfillRes.body.errors).toBeUndefined();
    expect(
      postFulfillRes.body.data.billingWallet.formattedAvailableBalance,
    ).toBe("1500");
    expect(postFulfillRes.body.data.activeBillingSubscription).toMatchObject({
      planKey: "pro_monthly",
      status: "ACTIVE",
      cancelAtPeriodEnd: false,
      creditGrantsCount: { count: 1 },
      creditTransactionsCount: { count: 1 },
      creditGrants: {
        edges: [
          {
            node: {
              source: "SUBSCRIPTION",
              creditTransactionsCount: { count: 1 },
              creditTransactions: {
                edges: [{ node: { type: "GRANT" } }],
              },
            },
          },
        ],
      },
      creditTransactions: {
        edges: [{ node: { type: "GRANT" } }],
      },
    });
    expect(postFulfillRes.body.data.billingSubscriptionsCount.count).toBe(1);
    expect(postFulfillRes.body.data.billingOrdersCount.count).toBe(3);
    expect(postFulfillRes.body.data.billingCreditGrantsCount.count).toBe(2);
    expect(postFulfillRes.body.data.billingCreditTransactionsCount.count).toBe(
      2,
    );
    const paidOrdersWithGrants = (
      postFulfillRes.body.data.billingOrders.edges as {
        node: {
          status: string;
          creditGrantsCount: { count: number };
          creditTransactionsCount: { count: number };
        };
      }[]
    ).filter((edge) => edge.node.status === "PAID");
    expect(paidOrdersWithGrants).toHaveLength(2);
    expect(
      paidOrdersWithGrants.every(
        (edge) =>
          edge.node.creditGrantsCount.count === 1 &&
          edge.node.creditTransactionsCount.count === 1,
      ),
    ).toBe(true);

    const portalRes = await gql(
      `mutation OpenPortal($input: BillingPortalSessionCreateInput) {
        billingPortalSessionCreate(input: $input) { portalUrl }
      }`,
      {
        input: {
          driver: "stripe",
          returnUrl: "https://app.example.com/settings/billing",
        },
      },
      { cookies: ownerCookies, workspaceId },
    );
    expect(portalRes.body.errors).toBeUndefined();
    expect(portalRes.body.data.billingPortalSessionCreate.portalUrl).toContain(
      "cus_http_1",
    );

    const cancelRes = await gql(
      `mutation CancelSub($input: BillingSubscriptionCancelInput) {
        billingSubscriptionCancel(input: $input) { id cancelAtPeriodEnd }
      }`,
      { input: { name: "default", immediate: false } },
      { cookies: ownerCookies, workspaceId },
    );
    expect(cancelRes.body.errors).toBeUndefined();
    expect(
      cancelRes.body.data.billingSubscriptionCancel.cancelAtPeriodEnd,
    ).toBe(true);
    expect(driver.canceledIds).toContain("sub_http_1");

    const resumeRes = await gql(
      `mutation ResumeSub($input: BillingSubscriptionResumeInput) {
        billingSubscriptionResume(input: $input) { id cancelAtPeriodEnd }
      }`,
      { input: { name: "default" } },
      { cookies: ownerCookies, workspaceId },
    );
    expect(resumeRes.body.errors).toBeUndefined();
    expect(
      resumeRes.body.data.billingSubscriptionResume.cancelAtPeriodEnd,
    ).toBe(false);
    expect(driver.resumedIds).toContain("sub_http_1");

    // Direct plan-change confirmation session (pro_monthly -> team_monthly) + webhook update
    const planChangeRes = await gql(
      `mutation UpgradePlan($input: BillingPlanChangeSessionCreateInput!) {
        billingPlanChangeSessionCreate(input: $input) {
          targetPlanKey
          externalSessionId
          url
          subscription { id planKey }
        }
      }`,
      {
        input: {
          targetPlanKey: "team_monthly",
          returnUrl: "https://app.example.com/settings/billing",
          promotionCode: "UPGRADE20",
          allowPromotionCodes: true,
        },
      },
      { cookies: ownerCookies, workspaceId },
    );
    expect(planChangeRes.body.errors).toBeUndefined();
    expect(
      planChangeRes.body.data.billingPlanChangeSessionCreate,
    ).toMatchObject({
      targetPlanKey: "team_monthly",
      externalSessionId: "bps_e2e_team_monthly",
      url: "https://billing.stripe.test/plan-change/sub_http_1/price_team_monthly",
      subscription: { planKey: "pro_monthly" },
    });

    await webhookService.processEvent("stripe", {
      kind: "subscription.upserted",
      externalEventId: "evt_http_sub_upgrade",
      occurredAt: "2026-12-23T00:00:00.000Z",
      workspaceId,
      grantCycleCredits: false,
      subscription: {
        externalSubscriptionId: "sub_http_1",
        externalCustomerId: "cus_http_1",
        externalProductId: "price_team_monthly",
        status: BillingSubscriptionStatus.ACTIVE,
        currentPeriodStart: "2026-12-22T00:00:00.000Z",
        currentPeriodEnd: "2027-01-22T00:00:00.000Z",
      },
    });

    const upgradedSubRes = await gql(
      `query UpgradedSub { activeBillingSubscription { planKey status } }`,
      {},
      { cookies: ownerCookies, workspaceId },
    );
    expect(upgradedSubRes.body.data.activeBillingSubscription).toEqual({
      planKey: "team_monthly",
      status: "ACTIVE",
    });

    // Add second user with read-only `member` role and verify CASL allows read but rejects mutations with FORBIDDEN
    const seedEm = orm.em.fork();
    const readerUser = await seedEm.findOneOrFail(User, {
      email: "reader@billing.test",
    });
    seedEm.create(WorkspaceMember, {
      workspace: workspaceId,
      user: readerUser,
      name: "Reader",
      email: "reader@billing.test",
      roles: ["member"],
    });
    await seedEm.flush();

    const readerWalletRes = await gql(
      `query ReaderWallet { billingWallet { formattedAvailableBalance } }`,
      {},
      { cookies: readerCookies, workspaceId },
    );
    expect(readerWalletRes.body.errors).toBeUndefined();
    expect(
      readerWalletRes.body.data.billingWallet.formattedAvailableBalance,
    ).toBe("1500");

    const forbiddenMutRes = await gql(
      `mutation ReaderTryCancel {
        billingSubscriptionCancel { id }
      }`,
      {},
      { cookies: readerCookies, workspaceId },
    );
    expect(forbiddenMutRes.body.errors).toBeDefined();
    expect(forbiddenMutRes.body.errors[0].extensions?.code).toBe("FORBIDDEN");
  });
});
