import { describeEnumType } from "@nest-boot/graphql";

/** Entry classification of an immutable workspace Credits transaction. */
export enum BillingCreditTransactionType {
  GRANT = "grant",
  CONSUME = "consume",
  EXPIRE = "expire",
  REFUND = "refund",
  ADJUST = "adjust",
}

describeEnumType(BillingCreditTransactionType, {
  name: "BillingCreditTransactionType",
  description:
    "Classification of an immutable workspace Credits transaction entry.",
  valuesMap: {
    GRANT: {
      description:
        "Credits added to the wallet from a plan cycle, top-up, or bonus.",
    },
    CONSUME: {
      description: "Credits deducted for usage consumption.",
    },
    EXPIRE: {
      description: "Remaining Credits written off when a grant expired.",
    },
    REFUND: {
      description: "Unconsumed Credits reversed due to a payment refund.",
    },
    ADJUST: {
      description: "Administrative debit or credit adjustment.",
    },
  },
});
