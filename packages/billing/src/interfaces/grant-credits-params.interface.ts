import type { WorkspaceMember } from "@nest-boot/auth";

import type { BillingOrder } from "../entities/billing-order.entity.js";
import type { BillingSubscription } from "../entities/billing-subscription.entity.js";
import type { BillingCreditGrantSource } from "../enums/billing-credit-grant-source.enum.js";

/** Parameters for granting a new Credits bucket to a workspace wallet. */
export interface GrantCreditsParams {
  /** Workspace UUIDv7 identifier receiving the Credits. */
  readonly workspaceId: string;
  /** Atomic `BIGINT` credit amount to grant (must be `> 0n`). */
  readonly amount: bigint;
  /** Origin category of the grant. */
  readonly source: BillingCreditGrantSource;
  /** Unique idempotency key preventing duplicate grants on retries/replays. */
  readonly idempotencyKey: string;
  /** Optional deduction priority (lower numbers are consumed first). */
  readonly priority?: number;
  /** Optional UTC expiration timestamp (`null` for non-expiring grants). */
  readonly expiresAt?: Date | null;
  /** Optional originating order entity or ID. */
  readonly order?: BillingOrder | string | null;
  /** Optional originating subscription entity or ID. */
  readonly subscription?: BillingSubscription | string | null;
  /** Optional workspace member actor performing a manual grant. */
  readonly actor?: WorkspaceMember | string | null;
  /** Optional human-readable description stored on the ledger transaction. */
  readonly description?: string | null;
  /** Optional structured metadata stored on the grant and transaction. */
  readonly metadata?: Record<string, unknown>;
}
