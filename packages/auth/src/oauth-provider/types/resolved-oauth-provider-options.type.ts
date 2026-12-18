import type { AuthFeatureOptions } from "../../core/interfaces/auth-feature-options.interface.js";
import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";

/** Workspace OAuth policy combined with the application's public endpoints. */
export type ResolvedOAuthProviderOptions = NonNullable<
  AuthFeatureOptions["oauthProvider"]
> & {
  enabled: true;
  resources: readonly OAuthResourceOptions[];
  consentPage: string;
};
