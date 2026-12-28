import { GraphQLError, Kind } from "graphql";
import { describe, expect, it, vi } from "vitest";

import { GraphQLBillingBigInt } from "../billing-big-int.constants.js";
import { BillingDriver } from "../drivers/billing.driver.js";
import { BillingSubscriptionStatus } from "../enums/billing-subscription-status.enum.js";
import { BillingUnsupportedOperationError } from "../errors/billing-unsupported-operation.error.js";
import type { BillingDriverCapabilities } from "../interfaces/billing-driver-capabilities.interface.js";
import { ProcessBillingWebhookJob } from "../jobs/process-billing-webhook.job.js";
import { formatAtomicCredits } from "./format-atomic-credits.util.js";
import { formatCurrencyMinorUnits } from "./format-currency-minor-units.util.js";
import { parseCurrencyMinorUnits } from "./parse-currency-minor-units.util.js";
import { resolveBillingOptions } from "./resolve-billing-options.util.js";
import { toAtomicCredits } from "./to-atomic-credits.util.js";

class MinimalTestDriver extends BillingDriver {
  readonly name = "minimal";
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

  createCheckoutSession() {
    return Promise.resolve({
      externalSessionId: "s_1",
      checkoutUrl: "https://pay.test/s_1",
    });
  }

  parseWebhook() {
    return Promise.resolve([]);
  }
}

describe("resolveBillingOptions & BillingDriver defaults", () => {
  it("validates scale, defaultTopUpExpiresInDays, and duplicate catalog keys", () => {
    expect(resolveBillingOptions().credit.code).toBe("credits");
    expect(
      resolveBillingOptions({ credit: { defaultTopUpExpiresInDays: null } })
        .credit.defaultTopUpExpiresInDays,
    ).toBeNull();

    expect(() => resolveBillingOptions({ credit: { scale: -1 } })).toThrow(
      /credit\.scale/,
    );
    expect(() => resolveBillingOptions({ credit: { scale: 19 } })).toThrow(
      /credit\.scale/,
    );
    expect(() =>
      resolveBillingOptions({ credit: { defaultTopUpExpiresInDays: 0 } }),
    ).toThrow(/defaultTopUpExpiresInDays/);

    expect(() =>
      resolveBillingOptions({
        catalog: {
          plans: [
            { key: "p1", name: "P1", providers: {} },
            { key: "p1", name: "P1 Dup", providers: {} },
          ],
        },
      }),
    ).toThrow(/Duplicate billing plan key/);

    expect(() =>
      resolveBillingOptions({
        catalog: {
          topUpPacks: [
            { key: "k1", name: "K1", credits: 10, providers: {} },
            { key: "k1", name: "K1 Dup", credits: 20, providers: {} },
          ],
        },
      }),
    ).toThrow(/Duplicate billing top-up pack key/);

    expect(() => formatAtomicCredits(10n, -1)).toThrow(RangeError);
    expect(formatAtomicCredits(-2_500_000n, 6)).toBe("-2.5");
  });

  it("rejects optional BillingDriver lifecycle methods by default with BillingUnsupportedOperationError", async () => {
    const driver = new MinimalTestDriver();

    await expect(
      driver.createPortalSession({ workspaceId: "ws_1" }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(
      driver.createPlanChangeSession({
        workspaceId: "ws_1",
        externalSubscriptionId: "sub_1",
        targetPlanKey: "pro",
        targetExternalProductId: "prod_1",
        metadata: {},
      }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(
      driver.cancelSubscription({ externalSubscriptionId: "sub_1" }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(
      driver.resumeSubscription({
        workspaceId: "ws_1",
        externalSubscriptionId: "sub_1",
      }),
    ).rejects.toBeInstanceOf(BillingUnsupportedOperationError);
    await expect(driver.fetchSubscription("sub_1")).resolves.toBeNull();
  });

  it("coerces and validates GraphQLBillingBigInt scalar, currency minor units, and ProcessBillingWebhookJob", async () => {
    expect(GraphQLBillingBigInt.coerceOutputValue(42n)).toBe("42");
    expect(GraphQLBillingBigInt.coerceOutputValue(15)).toBe("15");
    expect(GraphQLBillingBigInt.coerceOutputValue(" -99 ")).toBe("-99");
    expect(() => GraphQLBillingBigInt.coerceOutputValue("12.34")).toThrow(
      GraphQLError,
    );

    expect(GraphQLBillingBigInt.coerceInputValue(100n)).toBe(100n);
    expect(GraphQLBillingBigInt.coerceInputValue(25)).toBe(25n);
    expect(GraphQLBillingBigInt.coerceInputValue(" 500 ")).toBe(500n);
    expect(() => GraphQLBillingBigInt.coerceInputValue("abc")).toThrow(
      GraphQLError,
    );

    const coerceLiteral = GraphQLBillingBigInt.coerceInputLiteral;
    if (!coerceLiteral) {
      throw new Error("Expected coerceInputLiteral on GraphQLBillingBigInt");
    }
    expect(coerceLiteral({ kind: Kind.INT, value: "77" })).toBe(77n);
    expect(coerceLiteral({ kind: Kind.STRING, value: "-88" })).toBe(-88n);
    expect(() => coerceLiteral({ kind: Kind.BOOLEAN, value: true })).toThrow(
      GraphQLError,
    );

    expect(formatCurrencyMinorUnits(1999n, "USD")).toBe("19.99");
    expect(formatCurrencyMinorUnits(3000, "JPY")).toBe("3000");
    expect(formatCurrencyMinorUnits("500", "INVALID_ISO")).toBe("5.00");
    expect(() => formatCurrencyMinorUnits(1.5, "USD")).toThrow(RangeError);
    expect(() => formatCurrencyMinorUnits("abc", "USD")).toThrow(RangeError);
    expect(() => formatCurrencyMinorUnits(-1n, "USD")).toThrow(RangeError);

    expect(parseCurrencyMinorUnits("19.99", "USD")).toBe("1999");
    expect(parseCurrencyMinorUnits("19.995", "USD")).toBe("2000");
    expect(parseCurrencyMinorUnits("-500", "JPY")).toBe("-500");
    expect(parseCurrencyMinorUnits("10.50", "INVALID_ISO")).toBe("1050");
    expect(() => parseCurrencyMinorUnits("not-a-number", "USD")).toThrow(
      RangeError,
    );
    expect(() => toAtomicCredits("bad", 6)).toThrow(RangeError);

    const tempJob = new ProcessBillingWebhookJob();
    expect(
      tempJob.dataSchema.safeParse({
        driver: "stripe",
        event: {
          kind: "subscription.upserted",
          externalEventId: "evt:1",
          occurredAt: "2026-12-24T00:00:00.000Z",
          grantCycleCredits: false,
          subscription: {
            externalSubscriptionId: "sub_1",
            status: BillingSubscriptionStatus.ACTIVE,
          },
        },
      }).success,
    ).toBe(true);
    expect(
      tempJob.dataSchema.safeParse({
        driver: "stripe",
        event: { kind: "invalid" },
      }).success,
    ).toBe(false);

    const addSpy = vi.spyOn(tempJob, "add").mockResolvedValue({} as never);
    await tempJob.enqueue(
      "stripe",
      {
        kind: "payment.succeeded",
        externalEventId: "evt:colon:1",
        occurredAt: "2026-12-24T00:00:00.000Z",
        externalPaymentId: "pi_1",
        metadata: {},
      },
      2,
    );
    expect(addSpy).toHaveBeenCalledWith(
      expect.objectContaining({ driver: "stripe" }),
      { jobId: "stripe--payment.succeeded--evt--colon--1--2" },
    );
  });
});
