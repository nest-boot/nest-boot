/** Parameters for creating a hosted subscription plan-change confirmation session for a workspace. */
export interface StartPlanChangeParams {
  /** Target workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Target catalog `planKey` to upgrade or downgrade to. */
  readonly targetPlanKey: string;
  /** Optional specific local `BillingSubscription.id` (defaults to active `"default"` slot). */
  readonly subscriptionId?: string;
  /** Optional logical subscription slot name when `subscriptionId` is omitted (defaults to `"default"`). */
  readonly name?: string;
  /** Optional customer email. */
  readonly customerEmail?: string;
  /** Optional URL to redirect the customer back to after confirming the plan change. */
  readonly returnUrl?: string;
  /** Optional readable promotion code string (such as `"UPGRADE20"`) applied to the target plan. */
  readonly promotionCode?: string;
  /** Whether to display a promotion code input on the confirmation page (when supported by the provider). */
  readonly allowPromotionCodes?: boolean;
  /** Optional extra metadata merged into provider metadata. */
  readonly metadata?: Record<string, string>;
  /** Optional driver-specific escape-hatch options. */
  readonly providerOptions?: Record<string, unknown>;
}
