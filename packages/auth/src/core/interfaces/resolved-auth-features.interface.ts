/** Normalized boolean flags for all optional authentication features. */
export interface ResolvedAuthFeatures {
  /** Whether platform administration APIs are enabled. */
  admin: boolean;
  /** Whether workspaces, members, and invitations are enabled. */
  workspace: boolean;
  /** Whether system accounts are persisted (admin or system API keys). */
  systemAccount: boolean;
  /** Whether user-owned API keys are enabled. */
  userApiKey: boolean;
  /** Whether workspace-member API keys are enabled. */
  workspaceApiKey: boolean;
  /** Whether system-account API keys are enabled. */
  systemApiKey: boolean;
  /** Whether system-account API-key management resolvers/services are enabled. */
  systemApiKeyManagement: boolean;
  /** Whether any API-key scope is enabled. */
  apiKey: boolean;
  /** Whether any API-key GraphQL operations are exposed. */
  apiKeyGraphQL: boolean;
}
