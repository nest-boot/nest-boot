import type { WorkspaceMember } from "@nest-boot/auth";

/** Parameters for starting a subscription or top-up checkout session for a workspace. */
export interface StartCheckoutParams {
  /** Target workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Catalog `planKey` (for subscription checkout) or `topUpPackKey` (for top-up checkout). */
  readonly itemKey: string;
  /** Optional explicit driver name (defaults to `defaultDriver`). */
  readonly driver?: string;
  /** Optional customer email pre-filled on checkout. */
  readonly customerEmail?: string;
  /** Redirect URL after successful payment. */
  readonly successUrl?: string;
  /** Redirect URL when checkout is canceled. */
  readonly cancelUrl?: string;
  /** Optional trial period override in days (`0` suppresses trial on a trial-enabled plan; `undefined` uses `plan.trialDays`). */
  readonly trialDays?: number;
  /** Optional readable promotion code string (such as `"LAUNCH50"`) pre-applied to checkout. */
  readonly promotionCode?: string;
  /** Whether to show promotion/coupon code input on checkout. */
  readonly allowPromotionCodes?: boolean;
  /** Optional initiating workspace member for audit attribution. */
  readonly createdBy?: WorkspaceMember | string | null;
  /** Optional extra metadata merged into the provider checkout metadata. */
  readonly metadata?: Record<string, string>;
  /** Optional driver-specific escape-hatch options. */
  readonly providerOptions?: Record<string, unknown>;
}
