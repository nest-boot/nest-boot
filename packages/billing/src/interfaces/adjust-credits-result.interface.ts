import type { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";
import type { BillingCreditTransaction } from "../entities/billing-credit-transaction.entity.js";
import type { CreditAllocation } from "./credit-allocation.interface.js";

/** Result returned by `BillingCreditService.adjust`. */
export interface AdjustCreditsResult {
  /** Recorded (or deduplicated) `ADJUST` ledger transaction. */
  readonly transaction: BillingCreditTransaction;
  /** Workspace wallet atomic balance immediately after the adjustment. */
  readonly balanceAfter: bigint;
  /** Created `MANUAL` credit grant bucket when `delta > 0n`, or `null` on negative adjustments / replays without a bucket. */
  readonly grant: BillingCreditGrant | null;
  /** Per-grant FEFO deductions when `delta < 0n` (empty when `delta > 0n`). */
  readonly allocations: readonly CreditAllocation[];
  /** Uncovered overdraft portion when `delta < 0n` and `allowOverdraft: true`. */
  readonly overdraftAmount: bigint;
  /** `true` when an existing transaction matched `idempotencyKey` without re-applying the delta. */
  readonly deduplicated: boolean;
}
