/** Parameters for resuming a subscription that is scheduled to cancel at period end. */
export interface ResumeSubscriptionParams {
  /** Workspace UUIDv7 identifier owning the subscription. */
  readonly workspaceId: string;
  /** Provider-specific subscription identifier (`sub_...` on Stripe or `ORD_...` on Waffo Pancake). */
  readonly externalSubscriptionId: string;
  /** Optional provider-specific customer identifier (`cus_...` or buyer identity). */
  readonly externalCustomerId?: string;
}
