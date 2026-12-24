import type { BillingCreditTransaction } from "../entities/billing-credit-transaction.entity.js";
import type { CreditAllocation } from "./credit-allocation.interface.js";

/** Result returned by `BillingCreditService.consume`. */
export interface ConsumeCreditsResult {
  /** Persisted immutable `CONSUME` transaction record. */
  readonly transaction: BillingCreditTransaction;
  /** Updated wallet balance in atomic units after deduction. */
  readonly balanceAfter: bigint;
  /** Per-grant FEFO deduction breakdown. */
  readonly allocations: readonly CreditAllocation[];
  /** Uncovered atomic overdraft amount when `allowOverdraft` absorbed a shortfall (`0n` otherwise). */
  readonly overdraftAmount: bigint;
  /** Whether an existing transaction was returned due to `idempotencyKey` deduplication. */
  readonly deduplicated: boolean;
}
