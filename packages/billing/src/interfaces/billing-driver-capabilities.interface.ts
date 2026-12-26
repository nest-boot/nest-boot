/** Feature flags describing which optional capabilities a billing driver supports. */
export interface BillingDriverCapabilities {
  /** Supports recurring provider-managed subscriptions. */
  readonly subscription: boolean;
  /** Supports one-time checkout payments (such as prepaid Credits top-ups). */
  readonly oneTimePayment: boolean;
  /** Supports arbitrary custom monetary amounts at checkout without a pre-created catalog ID. */
  readonly customAmountPayment: boolean;
  /** Supports hosted customer self-service billing portal links. */
  readonly customerPortal: boolean;
  /** Supports creating a hosted confirmation session to upgrade or downgrade an active subscription plan. */
  readonly planChangeSession: boolean;
  /** Supports canceling active subscriptions programmatically via server API. */
  readonly apiCancelSubscription: boolean;
  /** Supports resuming a subscription scheduled for period-end cancellation via server API. */
  readonly apiResumeSubscription: boolean;
  /** Supports querying current subscription snapshots directly from the provider API. */
  readonly fetchSubscription: boolean;
}
