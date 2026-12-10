/** Opt-in API-key owner scopes registered on the NestJS module graph. */
export interface AuthApiKeyFeaturesOptions {
  /** Enables user-owned API keys. */
  user?: boolean;
  /** Enables workspace-member API keys (requires `features.workspace: true`). */
  workspace?: boolean;
  /** Enables system-account API keys. */
  system?: boolean;
}
