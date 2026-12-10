import type { AuthApiKeyFeaturesOptions } from "../../api-key/interfaces/auth-api-key-features-options.interface.js";

/** Synchronous feature topology registered on the NestJS module graph. */
export interface AuthFeaturesOptions {
  /** Enables platform administration APIs and system accounts. */
  admin?: boolean;
  /** Enables workspaces, members, and invitations. */
  workspace?: boolean;
  /** Enables API-key authentication and owner-scoped management APIs. */
  apiKey?: AuthApiKeyFeaturesOptions;
}
