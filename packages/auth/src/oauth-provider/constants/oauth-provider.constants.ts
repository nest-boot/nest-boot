import { AsyncLocalStorage } from "node:async_hooks";

/** Selection belongs to one signed OAuth consent submission, never to a browser session. */
export const consentWorkspace = new AsyncLocalStorage<string>();

/** Verified OAuth client, membership and permission ceiling for this resource request. */
export const OAUTH_GRANT = Symbol("OAUTH_GRANT");

/** JWT signing plugin provided only when the OAuth provider is enabled. */
export const OAUTH_JWT = Symbol("OAUTH_JWT");
