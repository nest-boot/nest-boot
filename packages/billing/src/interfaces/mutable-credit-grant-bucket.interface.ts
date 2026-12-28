import type { Opt } from "@mikro-orm/core";

import type { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";

/** Mutable grant bucket slice consumed in FEFO priority order. */
export interface MutableCreditGrantBucket {
  /** Grant UUIDv7 identifier. */
  readonly id: Opt<string>;
  /** Remaining unconsumed atomic Credit units in this bucket. */
  remainingAmount: bigint;
  /** Current lifecycle status of this grant bucket. */
  status: Opt<BillingCreditGrantStatus>;
}
