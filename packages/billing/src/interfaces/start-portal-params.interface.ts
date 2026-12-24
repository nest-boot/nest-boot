/** Parameters for creating a hosted customer self-service portal link for a workspace. */
export interface StartPortalParams {
  /** Target workspace UUIDv7 identifier. */
  readonly workspaceId: string;
  /** Optional explicit driver name (defaults to active subscription driver or `defaultDriver`). */
  readonly driver?: string;
  /** Optional fallback customer email when no `BillingCustomer` exists yet. */
  readonly customerEmail?: string;
  /** URL to return the user to after leaving the portal. */
  readonly returnUrl?: string;
  /** Optional driver-specific escape-hatch options. */
  readonly providerOptions?: Record<string, unknown>;
}
