import { createSign, generateKeyPairSync } from "node:crypto";

import {
  BillingOrderType,
  BillingSubscriptionStatus,
  BillingUnsupportedOperationError,
  BillingWebhookSignatureError,
} from "@nest-boot/billing";
import type { WaffoPancake } from "@waffo/pancake-ts";
import { describe, expect, it, vi } from "vitest";

import { WaffoPancakeBillingDriver } from "./waffo-pancake-billing.driver.js";

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

/**
 * Signs a simulated Waffo Pancake webhook payload with RSA-SHA256.
 * @param payloadObj - JSON-serializable webhook body.
 * @returns Raw body buffer and `X-Waffo-Signature` header value.
 */
function signWaffoPayload(payloadObj: Record<string, unknown>) {
  const raw = JSON.stringify(payloadObj);
  const timestamp = Date.now();
  const signer = createSign("RSA-SHA256");
  signer.update(`${String(timestamp)}.${raw}`);
  signer.end();
  const sig = signer.sign(privateKey, "base64");
  return {
    rawBody: Buffer.from(raw, "utf8"),
    header: `t=${String(timestamp)},v1=${sig}`,
  };
}

/**
 * Builds a `WaffoPancakeBillingDriver` backed by mocked SDK resources and the test RSA public key.
 * @param enableCustomAmount - Whether to configure `customAmountPayment` on the test driver.
 * @returns Driver instance and mocked resource methods.
 */
function createTestWaffoDriver(enableCustomAmount = true) {
  const createAuthenticatedCheckout = vi.fn();
  const createAuthenticatedPlanChange = vi.fn();
  const createCustomerPortalLink = vi.fn();
  const issueSessionToken = vi
    .fn()
    .mockResolvedValue({ token: "cust_tok_123" });
  const cancelSubscription = vi.fn();
  const reactivateSubscription = vi.fn();
  const customerFactory = vi.fn().mockReturnValue({ reactivateSubscription });
  const graphqlQuery = vi.fn();

  const mockClient = {
    checkout: {
      authenticated: {
        create: createAuthenticatedCheckout,
        createPlanChange: createAuthenticatedPlanChange,
      },
    },
    auth: {
      createCustomerPortalLink,
      issueSessionToken,
    },
    orders: {
      cancelSubscription,
    },
    graphql: {
      query: graphqlQuery,
    },
    customer: customerFactory,
  } as unknown as WaffoPancake;

  const driver = new WaffoPancakeBillingDriver({
    client: mockClient,
    storeId: "STO_test123",
    defaultCurrency: "USD",
    webhookPublicKey: publicKey,
    ...(enableCustomAmount
      ? {
          customAmountPayment: {
            productId: "PROD_custom_topup",
            taxCategory: "digital_goods",
          },
        }
      : {}),
  });

  return {
    driver,
    createAuthenticatedCheckout,
    createAuthenticatedPlanChange,
    createCustomerPortalLink,
    issueSessionToken,
    customerFactory,
    cancelSubscription,
    reactivateSubscription,
    graphqlQuery,
  };
}

describe("WaffoPancakeBillingDriver", () => {
  it("validates required constructor credentials", () => {
    expect(() => new WaffoPancakeBillingDriver({})).toThrow(/merchantId/);
  });

  it("creates authenticated checkout sessions bound to workspace identity", async () => {
    const { driver, createAuthenticatedCheckout } = createTestWaffoDriver();
    createAuthenticatedCheckout.mockResolvedValue({
      sessionId: "cs_waffo_1",
      checkoutUrl: "https://pancake.waffo.ai/checkout/cs_waffo_1#token=jwt",
      expiresAt: "2026-12-18T00:00:00.000Z",
      token: "jwt",
      tokenExpiresAt: "2026-12-17T00:05:00.000Z",
    });

    const result = await driver.createCheckoutSession({
      mode: BillingOrderType.TOP_UP,
      workspaceId: "ws_waffo_1",
      orderId: "ord_waffo_1",
      itemKey: "credits_1000",
      externalProductId: "PROD_credits1000",
      customerEmail: "founder@example.com",
      promotionCode: "LAUNCH50",
      allowPromotionCodes: true,
      successUrl: "https://app.example.com/billing?done=1",
      metadata: {
        workspaceId: "ws_waffo_1",
        orderId: "ord_waffo_1",
        itemKey: "credits_1000",
      },
    });

    expect(createAuthenticatedCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: "PROD_credits1000",
        currency: "USD",
        buyerIdentity: "ws_waffo_1",
        buyerEmail: "founder@example.com",
        orderMerchantExternalId: "ord_waffo_1",
        promotionCode: "LAUNCH50",
        allowPromotionCodes: true,
      }),
    );
    expect(result).toEqual({
      externalSessionId: "cs_waffo_1",
      checkoutUrl: "https://pancake.waffo.ai/checkout/cs_waffo_1#token=jwt",
      externalCustomerId: "ws_waffo_1",
      expiresAt: new Date("2026-12-18T00:00:00.000Z"),
    });

    // Dynamic custom-amount checkout via Waffo priceSnapshot
    expect(driver.capabilities.customAmountPayment).toBe(true);
    await driver.createCheckoutSession({
      mode: BillingOrderType.TOP_UP,
      workspaceId: "ws_waffo_1",
      orderId: "ord_waffo_custom",
      itemKey: "$custom",
      customAmount: 2500n,
      currency: "USD",
      metadata: { workspaceId: "ws_waffo_1" },
    });
    expect(createAuthenticatedCheckout).toHaveBeenLastCalledWith(
      expect.objectContaining({
        productId: "PROD_custom_topup",
        currency: "USD",
        priceSnapshot: {
          amount: "25.00",
          taxCategory: "digital_goods",
        },
      }),
    );

    // Rejects customAmount when customAmountPayment is not configured
    const unconfigured = createTestWaffoDriver(false);
    expect(unconfigured.driver.capabilities.customAmountPayment).toBe(false);
    await expect(
      unconfigured.driver.createCheckoutSession({
        mode: BillingOrderType.TOP_UP,
        workspaceId: "ws_waffo_1",
        orderId: "ord_unconf",
        itemKey: "$custom",
        customAmount: 1000n,
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
  });

  it("creates portal & plan-change links, cancels/resumes subscriptions, guards immediate cancel, and fetches via GraphQL", async () => {
    const {
      driver,
      createAuthenticatedPlanChange,
      createCustomerPortalLink,
      issueSessionToken,
      customerFactory,
      cancelSubscription,
      reactivateSubscription,
      graphqlQuery,
    } = createTestWaffoDriver();

    createCustomerPortalLink.mockResolvedValue({
      portalUrl:
        "https://pancake.waffo.ai/consumer/portal/store/STO_test123#token=jwt",
      expiresAt: "2026-12-17T01:00:00.000Z",
    });

    const portal = await driver.createPortalSession({
      workspaceId: "ws_waffo_1",
    });
    expect(createCustomerPortalLink).toHaveBeenCalledWith({
      storeId: "STO_test123",
      buyerIdentity: "ws_waffo_1",
    });
    expect(portal.portalUrl).toContain("STO_test123#token=jwt");

    expect(driver.capabilities.planChangeSession).toBe(true);
    createAuthenticatedPlanChange.mockResolvedValueOnce({
      sessionId: "SES_change_1",
      checkoutUrl:
        "https://checkout.waffo.ai/store/test/change/SES_change_1#token=jwt",
      expiresAt: "2026-12-24T00:00:00.000Z",
    });
    const planChange = await driver.createPlanChangeSession({
      workspaceId: "ws_waffo_1",
      externalSubscriptionId: "ORD_sub_123",
      targetPlanKey: "team_monthly",
      targetExternalProductId: "PROD_team_monthly",
      currency: "usd",
      returnUrl: "https://app.example.com/settings/billing",
      promotionCode: "UPGRADE20",
      allowPromotionCodes: true,
      metadata: { workspaceId: "ws_waffo_1", itemKey: "team_monthly" },
    });
    expect(createAuthenticatedPlanChange).toHaveBeenCalledWith({
      originOrderId: "ORD_sub_123",
      productId: "PROD_team_monthly",
      currency: "USD",
      buyerIdentity: "ws_waffo_1",
      successUrl: "https://app.example.com/settings/billing",
      promotionCode: "UPGRADE20",
      allowPromotionCodes: true,
      metadata: { workspaceId: "ws_waffo_1", itemKey: "team_monthly" },
    });
    expect(planChange).toEqual({
      externalSessionId: "SES_change_1",
      url: "https://checkout.waffo.ai/store/test/change/SES_change_1#token=jwt",
      externalCustomerId: "ws_waffo_1",
      expiresAt: new Date("2026-12-24T00:00:00.000Z"),
    });

    await driver.cancelSubscription({
      externalSubscriptionId: "ORD_sub_123",
    });
    expect(cancelSubscription).toHaveBeenCalledWith({
      orderId: "ORD_sub_123",
    });

    expect(driver.capabilities.apiResumeSubscription).toBe(true);
    await driver.resumeSubscription({
      workspaceId: "ws_waffo_1",
      externalSubscriptionId: "ORD_sub_123",
    });
    expect(issueSessionToken).toHaveBeenCalledWith({
      storeId: "STO_test123",
      buyerIdentity: "ws_waffo_1",
    });
    expect(customerFactory).toHaveBeenCalledWith("cust_tok_123");
    expect(reactivateSubscription).toHaveBeenCalledWith({
      orderId: "ORD_sub_123",
    });

    await expect(
      driver.cancelSubscription({
        externalSubscriptionId: "ORD_sub_123",
        immediate: true,
      }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);

    expect(driver.capabilities.fetchSubscription).toBe(true);
    graphqlQuery.mockResolvedValueOnce({
      data: {
        subscriptionOrder: {
          id: "ORD_sub_123",
          buyerEmail: "founder@example.com",
          status: "canceling",
          currentPeriodStart: "2026-12-01T00:00:00.000Z",
          currentPeriodEnd: "2027-01-01T00:00:00.000Z",
          canceledAt: "2026-12-15T00:00:00.000Z",
          subscriptionProduct: {
            id: "PROD_pro_monthly",
            name: "Pro Monthly",
          },
        },
      },
    });

    const fetched = await driver.fetchSubscription("ORD_sub_123");
    expect(fetched).toMatchObject({
      externalSubscriptionId: "ORD_sub_123",
      customerEmail: "founder@example.com",
      externalProductId: "PROD_pro_monthly",
      status: BillingSubscriptionStatus.ACTIVE,
      cancelAtPeriodEnd: true,
    });

    graphqlQuery.mockResolvedValueOnce({ data: { subscriptionOrder: null } });
    await expect(driver.fetchSubscription("ORD_missing")).resolves.toBeNull();

    for (const [rawStatus, expectedStatus] of [
      ["past_due", BillingSubscriptionStatus.PAST_DUE],
      ["canceled", BillingSubscriptionStatus.CANCELED],
      ["expired", BillingSubscriptionStatus.EXPIRED],
    ] as const) {
      graphqlQuery.mockResolvedValueOnce({
        data: {
          subscriptionOrder: {
            id: `ORD_${rawStatus}`,
            status: rawStatus,
          },
        },
      });
      const snap = await driver.fetchSubscription(`ORD_${rawStatus}`);
      expect(snap?.status).toBe(expectedStatus);
    }

    const storeless = new WaffoPancakeBillingDriver({
      client: driver.getClient(),
    });
    await expect(
      storeless.createPortalSession({ workspaceId: "ws_1" }),
    ).rejects.toThrow(/storeId/);
    await expect(
      storeless.resumeSubscription({
        workspaceId: "ws_1",
        externalSubscriptionId: "ORD_1",
      }),
    ).rejects.toThrow(/storeId/);
  });

  it("verifies RSA-SHA256 webhooks and normalizes one-time orders, subscriptions, plan changes, and refunds", async () => {
    const { driver, graphqlQuery } = createTestWaffoDriver();

    await expect(
      driver.parseWebhook(Buffer.from("{}"), {}),
    ).rejects.toBeInstanceOf(BillingWebhookSignatureError);

    // 1. One-time top-up order.completed (USD display amount "19.99" -> "1999" minor units)
    const orderSigned = signWaffoPayload({
      id: "PAY_1",
      eventId: "PAY_1",
      eventType: "order.completed",
      timestamp: "2026-12-17T00:00:00.000Z",
      storeId: "STO_test123",
      storeName: "Test Store",
      mode: "test",
      data: {
        orderId: "ORD_topup_1",
        orderStatus: "completed",
        buyerEmail: "founder@example.com",
        merchantProvidedBuyerIdentity: "ws_waffo_1",
        orderMerchantExternalId: "ord_local_1",
        currency: "USD",
        chargedAmount: "19.99",
        amount: "19.99",
        taxAmount: "1.99",
        listPrice: { total: "19.99", taxAmount: "1.99" },
        productName: "1,000 Credits Pack",
        paymentId: "PAY_1",
        orderMetadata: {
          workspaceId: "ws_waffo_1",
          orderId: "ord_local_1",
          itemKey: "credits_1000",
        },
      },
    });

    const orderEvents = await driver.parseWebhook(orderSigned.rawBody, {
      "x-waffo-signature": orderSigned.header,
    });
    expect(orderEvents).toEqual([
      expect.objectContaining({
        kind: "payment.succeeded",
        externalEventId: "order.completed:PAY_1",
        orderId: "ord_local_1",
        workspaceId: "ws_waffo_1",
        externalPaymentId: "ORD_topup_1",
        externalCustomerId: "ws_waffo_1",
        amount: "1999",
        taxAmount: "199",
        currency: "USD",
      }),
    ]);

    // 2. Subscription renewal (subscription.renewed)
    const renewedSigned = signWaffoPayload({
      id: "ORD_sub_1",
      eventId: "ORD_sub_1_p2",
      eventType: "subscription.renewed",
      timestamp: "2027-01-17T00:00:00.000Z",
      storeId: "STO_test123",
      storeName: "Test Store",
      mode: "test",
      data: {
        orderId: "ORD_sub_1",
        orderStatus: "active",
        buyerEmail: "founder@example.com",
        merchantProvidedBuyerIdentity: "ws_waffo_1",
        currency: "JPY",
        amount: "3000",
        taxAmount: "300",
        planPrice: { total: "3000", taxAmount: "300" },
        productName: "Pro Monthly",
        periodNumber: 2,
        currentPeriodStart: "2027-01-17T00:00:00.000Z",
        currentPeriodEnd: "2027-02-17T00:00:00.000Z",
        orderMetadata: {
          workspaceId: "ws_waffo_1",
          itemKey: "pro_monthly",
          externalProductId: "PROD_pro_monthly",
        },
      },
    });

    const renewedEvents = await driver.parseWebhook(renewedSigned.rawBody, {
      "x-waffo-signature": renewedSigned.header,
    });
    expect(renewedEvents).toEqual([
      expect.objectContaining({
        kind: "subscription.upserted",
        externalEventId: "subscription.renewed:ORD_sub_1_p2",
        workspaceId: "ws_waffo_1",
        planKey: "pro_monthly",
        grantCycleCredits: true,
        cycleKey: "period:2",
        payment: expect.objectContaining({
          amount: "3000",
          taxAmount: "300",
          currency: "JPY",
        }),
        subscription: expect.objectContaining({
          externalSubscriptionId: "ORD_sub_1",
          status: BillingSubscriptionStatus.ACTIVE,
          cancelAtPeriodEnd: false,
        }),
      }),
    ]);

    // 2b. Subscription plan_changed without productMetadata automatically resolves new productId via GraphQL
    graphqlQuery.mockResolvedValueOnce({
      data: {
        subscriptionOrder: {
          id: "ORD_sub_1",
          buyerEmail: "founder@example.com",
          status: "active",
          currentPeriodStart: "2027-01-17T00:00:00.000Z",
          currentPeriodEnd: "2027-02-17T00:00:00.000Z",
          canceledAt: null,
          subscriptionProduct: {
            id: "PROD_team_monthly",
            name: "Team Monthly",
          },
        },
      },
    });
    const planChangedSigned = signWaffoPayload({
      id: "ORD_sub_1",
      eventId: "ORD_sub_1_upgrade",
      eventType: "subscription.plan_changed",
      timestamp: "2027-01-20T00:00:00.000Z",
      storeId: "STO_test123",
      storeName: "Test Store",
      mode: "test",
      data: {
        orderId: "ORD_sub_1",
        orderStatus: "active",
        buyerEmail: "founder@example.com",
        merchantProvidedBuyerIdentity: "ws_waffo_1",
        currency: "USD",
        amount: "99.00",
        taxAmount: "0.00",
        planPrice: { total: "99.00", taxAmount: "0.00" },
        productName: "Team Monthly",
        currentPeriodStart: "2027-01-17T00:00:00.000Z",
        currentPeriodEnd: "2027-02-17T00:00:00.000Z",
        orderMetadata: {
          workspaceId: "ws_waffo_1",
          itemKey: "pro_monthly",
          externalProductId: "PROD_pro_monthly",
        },
      },
    });
    const planChangedEvents = await driver.parseWebhook(
      planChangedSigned.rawBody,
      { "x-waffo-signature": planChangedSigned.header },
    );
    expect(planChangedEvents).toEqual([
      expect.objectContaining({
        kind: "subscription.upserted",
        grantCycleCredits: false,
        planKey: undefined,
        subscription: expect.objectContaining({
          externalSubscriptionId: "ORD_sub_1",
          externalProductId: "PROD_team_monthly",
        }),
      }),
    ]);

    // 3. Refund succeeded
    const refundSigned = signWaffoPayload({
      id: "REF_1",
      eventId: "REF_1",
      eventType: "refund.succeeded",
      timestamp: "2026-12-18T00:00:00.000Z",
      storeId: "STO_test123",
      storeName: "Test Store",
      mode: "test",
      data: {
        orderId: "ORD_topup_1",
        buyerEmail: "founder@example.com",
        orderMerchantExternalId: "ord_local_1",
        currency: "USD",
        amount: "19.99",
        taxAmount: "1.99",
        refundedAmount: "19.99",
        originalChargedAmount: "19.99",
        productName: "1,000 Credits Pack",
        orderMetadata: { workspaceId: "ws_waffo_1" },
      },
    });

    const refundEvents = await driver.parseWebhook(refundSigned.rawBody, {
      "x-waffo-signature": refundSigned.header,
    });
    expect(refundEvents).toEqual([
      expect.objectContaining({
        kind: "payment.refunded",
        externalEventId: "refund.succeeded:REF_1",
        orderId: "ord_local_1",
        refundedAmount: "1999",
        isFullRefund: true,
      }),
    ]);

    // 4. Unhandled event + canceled / past_due / expired subscription status mapping
    const unhandledSigned = signWaffoPayload({
      id: "STO_1",
      eventId: "STO_1",
      eventType: "store.domain_changed",
      timestamp: "2026-12-18T00:00:00.000Z",
      storeId: "STO_test123",
      storeName: "Test Store",
      mode: "test",
      data: {},
    });
    await expect(
      driver.parseWebhook(unhandledSigned.rawBody, {
        "x-waffo-signature": unhandledSigned.header,
      }),
    ).resolves.toEqual([]);

    for (const [eventType, orderStatus, expected] of [
      ["subscription.canceled", "canceled", BillingSubscriptionStatus.CANCELED],
      ["subscription.past_due", "past_due", BillingSubscriptionStatus.PAST_DUE],
      ["subscription.renewed", "expired", BillingSubscriptionStatus.EXPIRED],
    ] as const) {
      const subSigned = signWaffoPayload({
        id: "ORD_s",
        eventId: `E_${eventType}_${orderStatus}`,
        eventType,
        timestamp: "2026-12-18T00:00:00.000Z",
        storeId: "STO_test123",
        storeName: "Test Store",
        mode: "test",
        data: {
          orderId: "ORD_s",
          orderStatus,
          buyerEmail: "a@b.c",
          currency: "USD",
          amount: "10.00",
          taxAmount: "0.00",
          productName: "Pro",
        },
      });
      const parsed = await driver.parseWebhook(subSigned.rawBody, {
        "x-waffo-signature": subSigned.header,
      });
      expect(parsed[0]).toMatchObject({
        kind: "subscription.upserted",
        subscription: { status: expected },
      });
    }
  });
});
