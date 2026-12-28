import type { WorkspaceMember } from "@nest-boot/auth";

/** Parameters for deducting Credits from a workspace wallet. */
export interface ConsumeCreditsParams {
  /** Workspace UUIDv7 identifier whose wallet is debited. */
  readonly workspaceId: string;
  /** Atomic `BIGINT` credit amount to deduct (must be `> 0n`). */
  readonly amount: bigint;
  /** Optional idempotency key preventing duplicate deductions across retries. */
  readonly idempotencyKey?: string | null;
  /**
   * Allow post-execution consumption to push the wallet balance slightly negative when
   * active grants do not cover the entire charge (defaults to `true` for streaming AI/API usage).
   * Set `false` to throw `BillingInsufficientCreditsError` when active grants are insufficient.
   */
  readonly allowOverdraft?: boolean;
  /** Optional workspace member or service-account actor triggering consumption. */
  readonly actor?: WorkspaceMember | string | null;
  /** Optional human-readable description for the transaction log. */
  readonly description?: string | null;
  /** Optional usage metadata (such as model name, token counts, or request ID). */
  readonly metadata?: Record<string, unknown>;
}
