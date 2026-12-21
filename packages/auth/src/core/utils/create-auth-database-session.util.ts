/**
 * Builds the complete Auth scope for initial, authenticated and cleared sessions.
 * @param identity - Resolved identity and separately selected workspace.
 * @param identity.authenticated - Whether a user or access credential has been verified.
 * @param identity.userId - Verified user, if present.
 * @param identity.workspaceId - Authorized workspace.
 * @param identity.memberId - Verified workspace membership.
 * @param identity.selectedWorkspaceId - Selected target, independent of authorization.
 * @returns Database role and Auth-owned session variables.
 */
export function createAuthDatabaseSession(
  identity: {
    authenticated?: boolean;
    userId?: string;
    workspaceId?: string;
    memberId?: string;
    selectedWorkspaceId?: string;
  } = {},
) {
  return {
    role: identity.authenticated ? "authenticated" : "anonymous",
    variables: {
      "app.auth.user.id": identity.userId ?? "",
      "app.auth.workspace.id": identity.workspaceId ?? "",
      "app.auth.workspace_member.id": identity.memberId ?? "",
      "app.selected.workspace.id": identity.selectedWorkspaceId ?? "",
    },
  };
}
