import { describeEnumType } from "@nest-boot/graphql";

/** Purchase intent type of a workspace billing order. */
export enum BillingOrderType {
  SUBSCRIPTION = "subscription",
  TOP_UP = "top_up",
}

describeEnumType(BillingOrderType, {
  name: "BillingOrderType",
  description: "Purchase intent category of a workspace billing order.",
  valuesMap: {
    SUBSCRIPTION: {
      description:
        "Recurring subscription checkout managed by the payment provider.",
    },
    TOP_UP: {
      description: "One-time prepaid Credits pack purchase.",
    },
  },
});
