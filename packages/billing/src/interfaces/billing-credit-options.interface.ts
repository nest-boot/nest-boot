/** Credit unit and precision settings for the workspace wallet ledger. */
export interface BillingCreditOptions {
  /** Machine-readable unit code (defaults to `"credits"`). */
  readonly code?: string;
  /** Decimal precision scale for atomic `BIGINT` storage (defaults to `6`, so `1 Credit = 1_000_000` atomic units). */
  readonly scale?: number;
  /** Default validity window in days for purchased top-up Credits when omitted on a pack (defaults to `365`). */
  readonly defaultTopUpExpiresInDays?: number | null;
}
