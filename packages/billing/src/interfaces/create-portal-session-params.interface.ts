/** Normalized input passed to `BillingDriver.createPortalSession`. */
export interface CreatePortalSessionParams {
  /** Local workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Known external customer identifier on this driver, if mapped. */
  readonly externalCustomerId?: string;
  /** Optional fallback customer email. */
  readonly customerEmail?: string;
  /** URL to return the user to when leaving the portal. */
  readonly returnUrl?: string;
  /** Driver-specific escape-hatch options. */
  readonly providerOptions?: Record<string, unknown>;
}
