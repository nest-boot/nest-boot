/** Breakdown of atomic Credits deducted from a single `BillingCreditGrant` bucket. */
export interface CreditAllocation {
  /** `BillingCreditGrant` UUIDv7 identifier. */
  readonly grantId: string;
  /** Atomic Credits deducted from this grant serialized as an integer string. */
  readonly amount: string;
}
