/**
 * Injection token for the private better-auth instance.
 * @internal
 */
export const AUTH_TOKEN = Symbol("AUTH");

/** Lazy fields used by Better Auth and omitted from public account records. */
export const ACCOUNT_CREDENTIAL_FIELDS = [
  "password",
  "accessToken",
  "refreshToken",
  "idToken",
] as const;

/** Request-context token for the independently selected workspace target. */
export const SELECTED_WORKSPACE = Symbol("SELECTED_WORKSPACE");
