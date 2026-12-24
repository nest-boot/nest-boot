import { describeEnumType } from "@nest-boot/graphql";

/** Payment lifecycle status of a workspace billing order. */
export enum BillingOrderStatus {
  PENDING = "pending",
  PAID = "paid",
  FAILED = "failed",
  CANCELED = "canceled",
  REFUNDED = "refunded",
  PARTIALLY_REFUNDED = "partially_refunded",
}

describeEnumType(BillingOrderStatus, {
  name: "BillingOrderStatus",
  description: "Payment and fulfillment status of a workspace billing order.",
  valuesMap: {
    PENDING: {
      description:
        "Checkout session created and awaiting payment confirmation.",
    },
    PAID: {
      description:
        "Payment succeeded and associated entitlements were granted.",
    },
    FAILED: {
      description: "Payment attempt failed before completion.",
    },
    CANCELED: {
      description: "Checkout expired or was canceled without payment.",
    },
    REFUNDED: {
      description: "Order payment was refunded in full.",
    },
    PARTIALLY_REFUNDED: {
      description: "Order payment was partially refunded.",
    },
  },
});
