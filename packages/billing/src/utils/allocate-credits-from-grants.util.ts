import { BillingCreditGrantStatus } from "../enums/billing-credit-grant-status.enum.js";
import type { CreditAllocation } from "../interfaces/credit-allocation.interface.js";
import type { MutableCreditGrantBucket } from "../interfaces/mutable-credit-grant-bucket.interface.js";

/**
 * Drains `requestedAmount` across ordered active grant buckets in-place, marking drained buckets `EXHAUSTED`.
 * @param grants - Locked active grant buckets ordered by `(priority ASC, expiresAt ASC NULLS LAST, createdAt ASC)`.
 * @param requestedAmount - Positive atomic credit units to deduct.
 * @returns Per-grant allocations and any uncovered `remainingToDeduct` remainder.
 */
export function allocateCreditsFromGrants(
  grants: readonly MutableCreditGrantBucket[],
  requestedAmount: bigint,
): {
  allocations: CreditAllocation[];
  remainingToDeduct: bigint;
} {
  let remainingToDeduct = requestedAmount;
  const allocations: CreditAllocation[] = [];

  for (const grant of grants) {
    if (remainingToDeduct === 0n) {
      break;
    }
    const take =
      remainingToDeduct < grant.remainingAmount
        ? remainingToDeduct
        : grant.remainingAmount;
    grant.remainingAmount -= take;
    if (grant.remainingAmount === 0n) {
      grant.status = BillingCreditGrantStatus.EXHAUSTED;
    }
    remainingToDeduct -= take;
    allocations.push({
      grantId: String(grant.id),
      amount: take.toString(),
    });
  }

  return { allocations, remainingToDeduct };
}
