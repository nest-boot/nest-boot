/** OAuth delegation verified for the current workspace membership. */
export interface OAuthGrant {
  readonly accessTokenId: string;
  readonly clientId: string;
  readonly memberId: string;
  readonly permissions: readonly string[];
}
