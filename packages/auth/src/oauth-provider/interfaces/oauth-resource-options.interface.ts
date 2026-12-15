/** A protected OAuth resource and its token policy. */
export interface OAuthResourceOptions {
  /** Public resource URL used as the access token audience. */
  identifier: string;
  /** Display name of the resource. */
  name?: string;
  /** Maximum access token lifetime in seconds. */
  accessTokenTtl?: number;
  /** Maximum refresh token lifetime in seconds. */
  refreshTokenTtl?: number;
  /** Scopes allowed for this resource, including offline_access when needed. */
  allowedScopes?: string[];
}
