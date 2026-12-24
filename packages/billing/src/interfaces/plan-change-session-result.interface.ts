/** Result returned by `BillingDriver.createPlanChangeSession`. */
export interface PlanChangeSessionResult {
  /** Optional provider session identifier (`bps_...` on Stripe, `sessionId` on Waffo Pancake). */
  readonly externalSessionId?: string;
  /** Hosted plan-change confirmation URL where the customer reviews proration and confirms the switch. */
  readonly url: string;
  /** Optional external customer identifier resolved or provisioned during session creation. */
  readonly externalCustomerId?: string;
  /** Optional UTC expiration timestamp for the confirmation link. */
  readonly expiresAt?: Date;
}
