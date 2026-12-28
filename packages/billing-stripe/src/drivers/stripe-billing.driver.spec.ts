import {
  BillingOrderType,
  BillingSubscriptionStatus,
  BillingUnsupportedOperationError,
  BillingWebhookSignatureError,
} from "@nest-boot/billing";
import { BadRequestException } from "@nestjs/common";
import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";

import { StripeBillingDriver } from "./stripe-billing.driver.js";

const WEBHOOK_SECRET = "whsec_test_secret_1234567890";

/**
 * Builds a `StripeBillingDriver` backed by mocked API resources and real Stripe webhook signing.
 * @param customProductId - Optional Stripe `prod_...` identifier for custom-amount `price_data` tests.
 * @returns Test driver and resource spies.
 */
function createTestDriver(customProductId?: string) {
  const realStripe = new Stripe("sk_test_1234567890");
  const createCheckout = vi.fn();
  const createPortal = vi.fn();
  const createCustomer = vi.fn();
  const updateSubscription = vi.fn();
  const cancelSubscription = vi.fn();
  const retrieveSubscription = vi.fn();
  const listPromotionCodes = vi.fn();

  const mockClient = {
    checkout: { sessions: { create: createCheckout } },
    billingPortal: { sessions: { create: createPortal } },
    customers: { create: createCustomer },
    promotionCodes: { list: listPromotionCodes },
    subscriptions: {
      update: updateSubscription,
      cancel: cancelSubscription,
      retrieve: retrieveSubscription,
    },
    webhooks: realStripe.webhooks,
  } as unknown as Stripe;

  const driver = new StripeBillingDriver({
    client: mockClient,
    webhookSecret: WEBHOOK_SECRET,
    ...(customProductId
      ? { customAmountPayment: { productId: customProductId } }
      : {}),
  });

  return {
    driver,
    realStripe,
    createCheckout,
    createPortal,
    createCustomer,
    updateSubscription,
    cancelSubscription,
    retrieveSubscription,
    listPromotionCodes,
  };
}

describe("StripeBillingDriver", () => {
  it("validates required constructor credentials", () => {
    expect(() => new StripeBillingDriver({ webhookSecret: "" })).toThrow(
      /webhookSecret/,
    );
    expect(
      () => new StripeBillingDriver({ webhookSecret: WEBHOOK_SECRET }),
    ).toThrow(/apiKey/);
  });

  it("creates a subscription checkout session with metadata and trial days", async () => {
    const { driver, createCheckout } = createTestDriver();
    createCheckout.mockResolvedValue({
      id: "cs_test_sub_1",
      url: "https://checkout.stripe.com/c/pay/cs_test_sub_1",
      customer: "cus_123",
      expires_at: 1_800_000_000,
    });

    const result = await driver.createCheckoutSession({
      mode: BillingOrderType.SUBSCRIPTION,
      workspaceId: "ws_1",
      orderId: "ord_1",
      itemKey: "pro_monthly",
      externalProductId: "price_pro_monthly",
      customerEmail: "team@example.com",
      trialDays: 14,
      allowPromotionCodes: true,
      successUrl: "https://app.example.com/billing?ok=1",
      cancelUrl: "https://app.example.com/billing?cancel=1",
      metadata: {
        workspaceId: "ws_1",
        orderId: "ord_1",
        itemKey: "pro_monthly",
      },
    });

    expect(createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        client_reference_id: "ord_1",
        customer_email: "team@example.com",
        allow_promotion_codes: true,
        line_items: [{ price: "price_pro_monthly", quantity: 1 }],
        subscription_data: {
          metadata: {
            workspaceId: "ws_1",
            orderId: "ord_1",
            itemKey: "pro_monthly",
          },
          trial_period_days: 14,
        },
      }),
    );
    expect(result).toEqual({
      externalSessionId: "cs_test_sub_1",
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_sub_1",
      externalCustomerId: "cus_123",
      expiresAt: new Date(1_800_000_000 * 1000),
    });
  });

  it("creates a one-time top-up checkout session with customer_creation always and resolves promotionCode", async () => {
    const { driver, createCheckout, listPromotionCodes } = createTestDriver();
    createCheckout.mockResolvedValue({
      id: "cs_test_topup_1",
      url: "https://checkout.stripe.com/c/pay/cs_test_topup_1",
      customer: null,
      expires_at: 1_800_000_000,
    });

    listPromotionCodes.mockResolvedValueOnce({
      data: [{ id: "promo_launch50" }],
    });
    await driver.createCheckoutSession({
      mode: BillingOrderType.TOP_UP,
      workspaceId: "ws_1",
      orderId: "ord_2",
      itemKey: "credits_1000",
      externalProductId: "price_credits_1000",
      customerEmail: "team@example.com",
      promotionCode: "LAUNCH50",
      allowPromotionCodes: true,
      metadata: { workspaceId: "ws_1", orderId: "ord_2" },
    });

    expect(listPromotionCodes).toHaveBeenCalledWith({
      code: "LAUNCH50",
      active: true,
      limit: 1,
    });
    const sentCheckoutArg = createCheckout.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(sentCheckoutArg).toMatchObject({
      mode: "payment",
      customer_creation: "always",
      discounts: [{ promotion_code: "promo_launch50" }],
      payment_intent_data: {
        metadata: { workspaceId: "ws_1", orderId: "ord_2" },
      },
    });
    expect(sentCheckoutArg.allow_promotion_codes).toBeUndefined();

    listPromotionCodes.mockResolvedValueOnce({ data: [] });
    await expect(
      driver.createCheckoutSession({
        mode: BillingOrderType.TOP_UP,
        workspaceId: "ws_1",
        orderId: "ord_bad_promo",
        itemKey: "credits_1000",
        externalProductId: "price_credits_1000",
        promotionCode: "EXPIRED99",
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      driver.createCheckoutSession({
        mode: BillingOrderType.TOP_UP,
        workspaceId: "ws_1",
        orderId: "ord_empty_promo",
        itemKey: "credits_1000",
        externalProductId: "price_credits_1000",
        promotionCode: "   ",
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // Dynamic custom-amount checkout via inline price_data (and optional customAmountPayment.productId)
    await driver.createCheckoutSession({
      mode: BillingOrderType.TOP_UP,
      workspaceId: "ws_1",
      orderId: "ord_custom_1",
      itemKey: "$custom",
      customAmount: 2500n,
      currency: "USD",
      customProductName: "2500 Credits Top-Up",
      metadata: { workspaceId: "ws_1", orderId: "ord_custom_1" },
    });
    expect(createCheckout).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "usd",
              unit_amount: 2500,
              product_data: { name: "2500 Credits Top-Up" },
            },
            quantity: 1,
          },
        ],
      }),
    );

    await expect(
      driver.createCheckoutSession({
        mode: BillingOrderType.SUBSCRIPTION,
        workspaceId: "ws_1",
        orderId: "ord_bad_sub_custom",
        itemKey: "$custom",
        customAmount: 1000n,
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);

    await expect(
      driver.createCheckoutSession({
        mode: BillingOrderType.TOP_UP,
        workspaceId: "ws_1",
        orderId: "ord_no_price",
        itemKey: "pack",
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    createCheckout.mockResolvedValueOnce({ id: "cs_no_url", url: null });
    await expect(
      driver.createCheckoutSession({
        mode: BillingOrderType.TOP_UP,
        workspaceId: "ws_1",
        orderId: "ord_no_url",
        itemKey: "pack",
        externalProductId: "price_1",
        metadata: {},
      }),
    ).rejects.toThrow(/did not return a hosted redirect URL/);

    const boundProduct = createTestDriver("prod_custom_credits");
    boundProduct.createCheckout.mockResolvedValue({
      id: "cs_custom_prod",
      url: "https://checkout.stripe.com/c/pay/cs_custom_prod",
    });
    await boundProduct.driver.createCheckoutSession({
      mode: BillingOrderType.TOP_UP,
      workspaceId: "ws_1",
      orderId: "ord_custom_2",
      itemKey: "$custom",
      customAmount: 1500n,
      currency: "EUR",
      metadata: {},
    });
    expect(boundProduct.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [
          {
            price_data: {
              currency: "eur",
              unit_amount: 1500,
              product: "prod_custom_credits",
            },
            quantity: 1,
          },
        ],
      }),
    );
  });

  it("creates portal & plan-change sessions and cancels/resumes subscriptions", async () => {
    const {
      driver,
      createPortal,
      createCustomer,
      updateSubscription,
      cancelSubscription,
      retrieveSubscription,
      listPromotionCodes,
    } = createTestDriver();

    createCustomer.mockResolvedValue({ id: "cus_lazy_99" });
    createPortal.mockResolvedValue({
      id: "bps_123",
      url: "https://billing.stripe.com/p/session/test",
    });

    const lazyPortal = await driver.createPortalSession({
      workspaceId: "ws_new",
      customerEmail: "new@example.com",
    });
    expect(createCustomer).toHaveBeenCalledWith({
      email: "new@example.com",
      metadata: { workspaceId: "ws_new" },
    });
    expect(lazyPortal).toEqual({
      portalUrl: "https://billing.stripe.com/p/session/test",
      externalCustomerId: "cus_lazy_99",
    });

    const portal = await driver.createPortalSession({
      workspaceId: "ws_1",
      externalCustomerId: "cus_123",
      returnUrl: "https://app.example.com/settings/billing",
    });
    expect(portal.portalUrl).toBe("https://billing.stripe.com/p/session/test");

    await driver.cancelSubscription({ externalSubscriptionId: "sub_123" });
    expect(updateSubscription).toHaveBeenCalledWith("sub_123", {
      cancel_at_period_end: true,
    });

    await driver.cancelSubscription({
      externalSubscriptionId: "sub_123",
      immediate: true,
    });
    expect(cancelSubscription).toHaveBeenCalledWith("sub_123");

    expect(driver.capabilities.apiResumeSubscription).toBe(true);
    await driver.resumeSubscription({
      workspaceId: "ws_1",
      externalSubscriptionId: "sub_123",
      externalCustomerId: "cus_123",
    });
    expect(updateSubscription).toHaveBeenCalledWith("sub_123", {
      cancel_at_period_end: false,
    });

    expect(driver.capabilities.planChangeSession).toBe(true);
    listPromotionCodes.mockResolvedValueOnce({
      data: [{ id: "promo_upgrade20" }],
    });
    retrieveSubscription.mockResolvedValueOnce({
      id: "sub_123",
      customer: "cus_123",
      items: { data: [{ id: "si_item_1" }] },
    });
    const planChange = await driver.createPlanChangeSession({
      workspaceId: "ws_1",
      externalSubscriptionId: "sub_123",
      targetPlanKey: "team_monthly",
      targetExternalProductId: "price_team_monthly",
      returnUrl: "https://app.example.com/settings/billing",
      promotionCode: "UPGRADE20",
      metadata: { workspaceId: "ws_1", itemKey: "team_monthly" },
    });
    expect(createPortal).toHaveBeenLastCalledWith({
      customer: "cus_123",
      return_url: "https://app.example.com/settings/billing",
      flow_data: {
        type: "subscription_update_confirm",
        subscription_update_confirm: {
          subscription: "sub_123",
          items: [{ id: "si_item_1", price: "price_team_monthly" }],
          discounts: [{ promotion_code: "promo_upgrade20" }],
        },
        after_completion: {
          type: "redirect",
          redirect: {
            return_url: "https://app.example.com/settings/billing",
          },
        },
      },
    });
    expect(planChange).toEqual({
      externalSessionId: "bps_123",
      url: "https://billing.stripe.com/p/session/test",
      externalCustomerId: "cus_123",
    });

    retrieveSubscription.mockResolvedValueOnce({
      id: "sub_empty",
      customer: "cus_123",
      items: { data: [] },
    });
    await expect(
      driver.createPlanChangeSession({
        workspaceId: "ws_1",
        externalSubscriptionId: "sub_empty",
        targetPlanKey: "team_monthly",
        targetExternalProductId: "price_team_monthly",
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    retrieveSubscription.mockResolvedValueOnce({
      id: "sub_no_cus",
      customer: null,
      items: { data: [{ id: "si_1" }] },
    });
    await expect(
      driver.createPlanChangeSession({
        workspaceId: "ws_1",
        externalSubscriptionId: "sub_no_cus",
        targetPlanKey: "team_monthly",
        targetExternalProductId: "price_team_monthly",
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("fetches remote subscriptions and normalizes customer.subscription.* lifecycle webhooks", async () => {
    const { driver, realStripe, retrieveSubscription } = createTestDriver();
    retrieveSubscription.mockResolvedValue({
      id: "sub_trial_1",
      customer: "cus_trial_1",
      status: "trialing",
      trial_end: 1_775_000_000,
      cancel_at_period_end: false,
      canceled_at: null,
      ended_at: null,
      metadata: {
        workspaceId: "ws_1",
        itemKey: "pro_monthly",
      },
      items: {
        data: [
          {
            price: { id: "price_pro_monthly" },
            current_period_start: 1_770_000_000,
            current_period_end: 1_775_000_000,
          },
        ],
      },
    });

    const fetched = await driver.fetchSubscription("sub_trial_1");
    expect(fetched).toMatchObject({
      externalSubscriptionId: "sub_trial_1",
      externalCustomerId: "cus_trial_1",
      externalProductId: "price_pro_monthly",
      status: BillingSubscriptionStatus.TRIALING,
      cancelAtPeriodEnd: false,
    });

    for (const [stripeStatus, expected] of [
      ["trialing", BillingSubscriptionStatus.TRIALING],
      ["active", BillingSubscriptionStatus.ACTIVE],
      ["past_due", BillingSubscriptionStatus.PAST_DUE],
      ["paused", BillingSubscriptionStatus.PAUSED],
      ["canceled", BillingSubscriptionStatus.CANCELED],
      ["incomplete_expired", BillingSubscriptionStatus.EXPIRED],
    ] as const) {
      const payload = JSON.stringify({
        id: `evt_sub_${stripeStatus}`,
        object: "event",
        type:
          stripeStatus === "trialing"
            ? "customer.subscription.created"
            : "customer.subscription.updated",
        created: 1_770_000_000,
        data: {
          object: {
            id: "sub_1",
            object: "subscription",
            customer: { id: "cus_obj_1" },
            status: stripeStatus,
            cancel_at_period_end: stripeStatus === "canceled",
            canceled_at: stripeStatus === "canceled" ? 1_770_000_050 : null,
            ended_at: stripeStatus === "canceled" ? 1_770_000_050 : null,
            metadata: { workspaceId: "ws_1", itemKey: "pro_monthly" },
            items: {
              data: [
                {
                  price: { id: "price_pro_monthly" },
                  current_period_start: 1_770_000_000,
                  current_period_end: 1_772_592_000,
                },
              ],
            },
          },
        },
      });
      const sig = realStripe.webhooks.generateTestHeaderString({
        payload,
        secret: WEBHOOK_SECRET,
      });
      const events = await driver.parseWebhook(Buffer.from(payload, "utf8"), {
        "stripe-signature": sig,
      });
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        kind: "subscription.upserted",
        grantCycleCredits: stripeStatus === "trialing",
        subscription: {
          status: expected,
          externalCustomerId: "cus_obj_1",
        },
      });
    }
  });

  it("verifies HMAC-SHA256 signatures and normalizes payment, subscription, and refund webhooks", async () => {
    const { driver, realStripe } = createTestDriver();

    await expect(
      driver.parseWebhook(Buffer.from("{}"), {}),
    ).rejects.toBeInstanceOf(BillingWebhookSignatureError);

    await expect(
      driver.parseWebhook(Buffer.from("{}"), {
        "stripe-signature": "t=123,v1=bad",
      }),
    ).rejects.toBeInstanceOf(BillingWebhookSignatureError);

    const signPayload = (payloadObj: Record<string, unknown>) => {
      const payload = JSON.stringify(payloadObj);
      const signature = realStripe.webhooks.generateTestHeaderString({
        payload,
        secret: WEBHOOK_SECRET,
      });
      return { rawBody: Buffer.from(payload, "utf8"), signature };
    };

    // 1. One-time top-up checkout.session.completed
    const topUpSigned = signPayload({
      id: "evt_topup_1",
      object: "event",
      type: "checkout.session.completed",
      created: 1_770_000_000,
      data: {
        object: {
          id: "cs_topup_1",
          object: "checkout.session",
          mode: "payment",
          payment_status: "paid",
          payment_intent: "pi_topup_1",
          customer: "cus_1",
          customer_details: { email: "buyer@example.com" },
          amount_total: 2000,
          total_details: { amount_tax: 200 },
          currency: "usd",
          metadata: {
            workspaceId: "ws_1",
            orderId: "ord_topup_1",
            itemKey: "credits_2000",
          },
        },
      },
    });

    const topUpEvents = await driver.parseWebhook(topUpSigned.rawBody, {
      "stripe-signature": topUpSigned.signature,
    });
    expect(topUpEvents).toEqual([
      expect.objectContaining({
        kind: "payment.succeeded",
        externalEventId: "evt_topup_1",
        orderId: "ord_topup_1",
        workspaceId: "ws_1",
        externalSessionId: "cs_topup_1",
        externalPaymentId: "pi_topup_1",
        externalCustomerId: "cus_1",
        customerEmail: "buyer@example.com",
        amount: "2000",
        taxAmount: "200",
        currency: "USD",
      }),
    ]);

    // 2. Recurring subscription invoice.paid (Stripe v23 parent.subscription_details)
    const invoiceSigned = signPayload({
      id: "evt_inv_1",
      object: "event",
      type: "invoice.paid",
      created: 1_770_000_100,
      data: {
        object: {
          id: "in_1",
          object: "invoice",
          billing_reason: "subscription_cycle",
          customer: "cus_1",
          customer_email: "buyer@example.com",
          amount_paid: 4900,
          total_taxes: [{ amount: 400 }],
          currency: "usd",
          hosted_invoice_url: "https://invoice.stripe.com/i/in_1",
          parent: {
            type: "subscription_details",
            subscription_details: {
              subscription: "sub_1",
              metadata: {
                workspaceId: "ws_1",
                orderId: "ord_sub_1",
                itemKey: "pro_monthly",
              },
            },
          },
          lines: {
            data: [
              {
                period: { start: 1_770_000_000, end: 1_772_592_000 },
                pricing: { price_details: { price: "price_pro_monthly" } },
              },
            ],
          },
        },
      },
    });

    const invoiceEvents = await driver.parseWebhook(invoiceSigned.rawBody, {
      "stripe-signature": invoiceSigned.signature,
    });
    expect(invoiceEvents).toEqual([
      expect.objectContaining({
        kind: "subscription.upserted",
        externalEventId: "evt_inv_1",
        workspaceId: "ws_1",
        planKey: "pro_monthly",
        grantCycleCredits: true,
        cycleKey: new Date(1_770_000_000 * 1000).toISOString(),
        payment: expect.objectContaining({
          externalPaymentId: "in_1",
          amount: "4900",
          taxAmount: "400",
          currency: "USD",
        }),
        subscription: expect.objectContaining({
          externalSubscriptionId: "sub_1",
          externalProductId: "price_pro_monthly",
          status: BillingSubscriptionStatus.ACTIVE,
        }),
      }),
    ]);

    // 2b. Mid-cycle upgrade proration invoice.paid (subscription_update) picks positive line & skips cycle grant
    const upgradeInvoiceSigned = signPayload({
      id: "evt_inv_upgrade",
      object: "event",
      type: "invoice.paid",
      created: 1_770_500_000,
      data: {
        object: {
          id: "in_upgrade_1",
          object: "invoice",
          billing_reason: "subscription_update",
          customer: "cus_1",
          amount_paid: 3500,
          currency: "usd",
          parent: {
            type: "subscription_details",
            subscription_details: {
              subscription: "sub_1",
              metadata: { workspaceId: "ws_1", itemKey: "pro_monthly" },
            },
          },
          lines: {
            data: [
              {
                amount: -1400,
                period: { start: 1_770_500_000, end: 1_772_592_000 },
                pricing: { price_details: { price: "price_pro_monthly" } },
              },
              {
                amount: 4900,
                period: { start: 1_770_500_000, end: 1_772_592_000 },
                pricing: { price_details: { price: "price_team_monthly" } },
              },
            ],
          },
        },
      },
    });
    const upgradeInvoiceEvents = await driver.parseWebhook(
      upgradeInvoiceSigned.rawBody,
      { "stripe-signature": upgradeInvoiceSigned.signature },
    );
    expect(upgradeInvoiceEvents).toEqual([
      expect.objectContaining({
        kind: "subscription.upserted",
        grantCycleCredits: false,
        subscription: expect.objectContaining({
          externalSubscriptionId: "sub_1",
          externalProductId: "price_team_monthly",
        }),
      }),
    ]);

    // 3. Charge refund
    const refundSigned = signPayload({
      id: "evt_ref_1",
      object: "event",
      type: "charge.refunded",
      created: 1_770_000_200,
      data: {
        object: {
          id: "ch_1",
          object: "charge",
          payment_intent: "pi_topup_1",
          amount: 2000,
          amount_refunded: 2000,
          refunded: true,
          currency: "usd",
          metadata: { workspaceId: "ws_1", orderId: "ord_topup_1" },
        },
      },
    });

    const refundEvents = await driver.parseWebhook(refundSigned.rawBody, {
      "stripe-signature": refundSigned.signature,
    });
    expect(refundEvents).toEqual([
      expect.objectContaining({
        kind: "payment.refunded",
        externalPaymentId: "pi_topup_1",
        refundedAmount: "2000",
        isFullRefund: true,
      }),
    ]);
  });
});
