/** Result returned by `BillingDriver.createPortalSession`. */
export interface PortalSessionResult {
  /** Hosted customer self-service portal URL. */
  readonly portalUrl: string;
  /** Optional UTC expiration timestamp for bearer-token portal links. */
  readonly expiresAt?: Date;
  /** Optional external customer identifier when lazily created by the driver during portal initialization. */
  readonly externalCustomerId?: string;
}
