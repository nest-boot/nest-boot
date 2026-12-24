import type { WorkspaceMember } from "@nest-boot/auth";

/** Parameters for manually adjusting a workspace wallet's Credits balance (`ADJUST` ledger entry). */
export interface AdjustCreditsParams {
  /** Workspace UUIDv7 identifier whose wallet is adjusted. */
  readonly workspaceId: string;
  /** Signed atomic `BIGINT` credit delta (`> 0n` adds a `MANUAL` grant bucket; `< 0n` deducts FEFO Credits; `0n` is rejected). */
  readonly delta: bigint;
  /** Required non-empty idempotency key preventing duplicate manual adjustments. */
  readonly idempotencyKey: string;
  /** Optional deduction priority when `delta > 0n` (defaults to `BILLING_GRANT_PRIORITY.MANUAL` = `25`). */
  readonly priority?: number;
  /** Optional UTC expiration timestamp when `delta > 0n` (`null` by default for non-expiring manual adjustments). */
  readonly expiresAt?: Date | null;
  /**
   * Allow negative adjustments (`delta < 0n`) to push the wallet balance below zero
   * when active grants are insufficient (defaults to `false`).
   */
  readonly allowOverdraft?: boolean;
  /** Optional workspace member or admin actor performing the adjustment. */
  readonly actor?: WorkspaceMember | string | null;
  /** Optional human-readable reason stored on the `ADJUST` ledger entry. */
  readonly description?: string | null;
  /** Optional structured metadata stored on the transaction (and created grant when `delta > 0n`). */
  readonly metadata?: Record<string, unknown>;
}
