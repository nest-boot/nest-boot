/** Result returned by `BillingDriver.createCheckoutSession`. */
export interface CheckoutSessionResult {
  /** Provider checkout session identifier. */
  readonly externalSessionId: string;
  /** Hosted checkout URL to redirect the customer to. */
  readonly checkoutUrl: string;
  /** Optional external customer identifier created or resolved during session creation. */
  readonly externalCustomerId?: string;
  /** Optional UTC timestamp when the checkout session expires. */
  readonly expiresAt?: Date;
}
