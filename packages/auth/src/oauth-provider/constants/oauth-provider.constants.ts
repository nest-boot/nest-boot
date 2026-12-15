import { AsyncLocalStorage } from "node:async_hooks";

/** Scope for refreshing tokens without an active browser session. */
export const OAUTH_OFFLINE_ACCESS = "offline_access";

/** Selection belongs to one signed OAuth consent submission, never to a browser session. */
export const consentWorkspace = new AsyncLocalStorage<string>();

/** Verified OAuth client, membership and permission ceiling for this resource request. */
export const OAUTH_GRANT = Symbol("OAUTH_GRANT");

/** JWT signing plugin provided only when the OAuth provider is enabled. */
export const OAUTH_JWT = Symbol("OAUTH_JWT");

/** Resource policies contributed by feature modules. */
export const OAUTH_RESOURCES = Symbol("OAUTH_RESOURCES");
