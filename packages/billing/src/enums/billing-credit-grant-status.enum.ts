import { describeEnumType } from "@nest-boot/graphql";

/** Consumption and expiration status of a workspace Credits grant bucket. */
export enum BillingCreditGrantStatus {
  ACTIVE = "active",
  EXHAUSTED = "exhausted",
  EXPIRED = "expired",
  REVOKED = "revoked",
}

describeEnumType(BillingCreditGrantStatus, {
  name: "BillingCreditGrantStatus",
  description:
    "Consumption and expiration lifecycle status of a Credits grant bucket.",
  valuesMap: {
    ACTIVE: {
      description: "Grant has remaining Credits available for consumption.",
    },
    EXHAUSTED: {
      description: "All Credits in the grant have been consumed.",
    },
    EXPIRED: {
      description:
        "Grant reached its expiration timestamp and remaining Credits were written off.",
    },
    REVOKED: {
      description:
        "Unconsumed Credits in the grant were revoked due to a refund or reversal.",
    },
  },
});
