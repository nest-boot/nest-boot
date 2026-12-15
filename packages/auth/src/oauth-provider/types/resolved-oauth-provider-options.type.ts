import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";

/** Workspace provider settings after URL defaults have been applied. */
export type ResolvedOAuthProviderOptions = NonNullable<
  AuthModuleOptions["oauthProvider"]
> & {
  resource: string;
  consentPage: string;
};
