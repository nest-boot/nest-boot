import { describeEnumType } from "@nest-boot/graphql";

/** Origin category of a workspace Credits grant bucket. */
export enum BillingCreditGrantSource {
  SUBSCRIPTION = "subscription",
  TOP_UP = "top_up",
  BONUS = "bonus",
  MANUAL = "manual",
}

describeEnumType(BillingCreditGrantSource, {
  name: "BillingCreditGrantSource",
  description: "Origin category of a workspace Credits grant bucket.",
  valuesMap: {
    SUBSCRIPTION: {
      description: "Recurring Credits included in a billing cycle of a plan.",
    },
    TOP_UP: {
      description: "Prepaid Credits purchased via a one-time top-up pack.",
    },
    BONUS: {
      description: "Promotional or onboarding bonus Credits.",
    },
    MANUAL: {
      description: "Administrative or support credit adjustment.",
    },
  },
});
