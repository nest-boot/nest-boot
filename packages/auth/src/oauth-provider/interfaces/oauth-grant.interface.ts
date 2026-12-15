/** OAuth delegation verified for the current workspace membership. */
export interface OAuthGrant {
  readonly ownerType: "workspace_member";
  readonly clientId: string;
  readonly memberId: string;
  readonly permissions: readonly string[];
}
