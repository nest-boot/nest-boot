import { describeEnumType } from "@nest-boot/graphql";

/** Normalized lifecycle status of a provider-managed workspace subscription. */
export enum BillingSubscriptionStatus {
  TRIALING = "trialing",
  ACTIVE = "active",
  PAST_DUE = "past_due",
  PAUSED = "paused",
  CANCELED = "canceled",
  EXPIRED = "expired",
}

describeEnumType(BillingSubscriptionStatus, {
  name: "BillingSubscriptionStatus",
  description:
    "Normalized lifecycle status of a provider-managed workspace subscription.",
  valuesMap: {
    TRIALING: {
      description: "Subscription is active inside its initial trial period.",
    },
    ACTIVE: {
      description: "Subscription is paid and in good standing.",
    },
    PAST_DUE: {
      description:
        "Renewal payment failed and is awaiting provider retry or recovery.",
    },
    PAUSED: {
      description: "Subscription billing and access are temporarily paused.",
    },
    CANCELED: {
      description: "Subscription has been terminated.",
    },
    EXPIRED: {
      description: "Subscription lapsed or trial ended without conversion.",
    },
  },
});
