import type { AuthInstance } from "./auth-instance.type.js";

/**
 * The upstream API surface consumed by application services.
 * @internal
 */
export type BetterAuthAdapter = Pick<AuthInstance, "$context"> & {
  api: Pick<
    AuthInstance["api"],
    | "accountInfo"
    | "changeEmail"
    | "changePassword"
    | "deleteUser"
    | "getAccessToken"
    | "getSession"
    | "linkSocialAccount"
    | "listSessions"
    | "listUserAccounts"
    | "refreshToken"
    | "requestPasswordReset"
    | "resetPassword"
    | "revokeOtherSessions"
    | "revokeSession"
    | "revokeSessions"
    | "sendVerificationEmail"
    | "setPassword"
    | "signInEmail"
    | "signInSocial"
    | "signOut"
    | "signUpEmail"
    | "unlinkAccount"
    | "updateUser"
    | "verifyPassword"
  >;
};
