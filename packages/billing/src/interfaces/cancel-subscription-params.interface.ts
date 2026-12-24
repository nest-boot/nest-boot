/** Normalized input passed to `BillingDriver.cancelSubscription`. */
export interface CancelSubscriptionParams {
  /** Provider subscription (or subscription order) identifier. */
  readonly externalSubscriptionId: string;
  /** Cancel immediately instead of scheduling cancellation at period end (when supported). */
  readonly immediate?: boolean;
  /** Driver-specific escape-hatch options. */
  readonly providerOptions?: Record<string, unknown>;
}
