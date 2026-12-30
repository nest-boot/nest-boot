import { AsyncLocalStorage } from "node:async_hooks";

/** Scope for refreshing tokens without an active browser session. */
export const OAUTH_OFFLINE_ACCESS = "offline_access";

/** Selection belongs to one signed OAuth consent submission, never to a browser session. */
export const consentWorkspace = new AsyncLocalStorage<string>();

/** Verified OAuth client, membership and permission ceiling for this resource request. */
export const OAUTH_GRANT = Symbol("OAUTH_GRANT");

/** Public wire prefixes. Better Auth stores hashes of the unprefixed secrets. */
export const OAUTH_TOKEN_PREFIX = {
  opaqueAccessToken: "oat_",
  refreshToken: "ort_",
} as const;

/** Resource policies contributed by feature modules. */
export const OAUTH_RESOURCES = Symbol("OAUTH_RESOURCES");
