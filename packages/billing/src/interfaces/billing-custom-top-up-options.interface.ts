/** Server-side pricing rate and bounds for dynamic custom-amount Credits top-up checkouts. */
export interface BillingCustomTopUpOptions {
  /** ISO 4217 currency code charged for custom top-ups (such as `"USD"`). */
  readonly currency: string;
  /** Price per unit block in minor currency units (for example `100` cents = `$1.00`). */
  readonly unitAmount: bigint | number;
  /** Whole display Credits granted per `unitAmount` block (defaults to `1`; e.g. `unitAmount: 100, creditsPerUnit: 100` => `$1.00` per `100` Credits). */
  readonly creditsPerUnit?: number;
  /** Minimum whole display Credits purchasable in one custom top-up (defaults to `creditsPerUnit` or `1`). */
  readonly minCredits?: number;
  /** Maximum whole display Credits purchasable in one custom top-up (defaults to `1_000_000`). */
  readonly maxCredits?: number;
  /** Validity window in days after purchase (`undefined` inherits `credit.defaultTopUpExpiresInDays`; `null` for non-expiring). */
  readonly expiresInDays?: number | null;
  /** Optional deduction priority override (defaults to `BILLING_GRANT_PRIORITY.TOP_UP` = `30`). */
  readonly priority?: number;
  /** Optional line-item product title displayed on hosted checkout pages (defaults to `"Custom Credits Top-Up"`). */
  readonly name?: string;
}
