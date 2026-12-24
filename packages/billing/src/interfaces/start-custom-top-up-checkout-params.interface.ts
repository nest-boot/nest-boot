import type { WorkspaceMember } from "@nest-boot/auth";

/** Parameters for initiating a dynamic custom-amount prepaid Credits top-up checkout session. */
export interface StartCustomTopUpCheckoutParams {
  /** Target workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Display Credits (or atomic `bigint` when `creditsIsAtomic: true`) to grant upon payment completion. */
  readonly credits: number | bigint;
  /** When `true`, `credits` is already expressed in atomic Credit units instead of display Credits. */
  readonly creditsIsAtomic?: boolean;
  /**
   * Explicit charge total in minor currency units (for example `2500n` for `$25.00`).
   * When omitted, calculated automatically from `catalog.customTopUp` (`credits / creditsPerUnit * unitAmount`).
   */
  readonly amount?: bigint;
  /**
   * ISO 4217 currency code (for example `"USD"`).
   * Defaults to `catalog.customTopUp.currency` when configured.
   */
  readonly currency?: string;
  /** Optional validity window in days (`undefined` uses `catalog.customTopUp.expiresInDays` or `defaultTopUpExpiresInDays`). */
  readonly expiresInDays?: number | null;
  /** Optional deduction priority override. */
  readonly priority?: number;
  /** Optional explicit driver name (defaults to `defaultDriver`). */
  readonly driver?: string;
  /** Optional line-item title shown on hosted checkout. */
  readonly productName?: string;
  /** Optional customer email pre-filled on checkout. */
  readonly customerEmail?: string;
  /** Redirect URL after successful payment. */
  readonly successUrl?: string;
  /** Redirect URL when checkout is canceled. */
  readonly cancelUrl?: string;
  /** Optional readable promotion code string (such as `"LAUNCH50"`) pre-applied to checkout. */
  readonly promotionCode?: string;
  /** Whether to show promotion/coupon code input on checkout. */
  readonly allowPromotionCodes?: boolean;
  /** Optional initiating workspace member for audit attribution. */
  readonly createdBy?: WorkspaceMember | string | null;
  /** Optional extra metadata merged into provider checkout metadata. */
  readonly metadata?: Record<string, string>;
  /** Optional driver-specific escape-hatch options. */
  readonly providerOptions?: Record<string, unknown>;
}
