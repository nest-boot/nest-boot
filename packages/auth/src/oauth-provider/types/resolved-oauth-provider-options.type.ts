import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";

/** Workspace provider settings after URL defaults have been applied. */
export type ResolvedOAuthProviderOptions = Omit<
  NonNullable<AuthModuleOptions["oauthProvider"]>,
  "resources"
> & {
  resources: readonly OAuthResourceOptions[];
  consentPage: string;
};
