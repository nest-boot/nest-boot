import type { ConfigService } from "@nest-boot/config";

import {
  DEFAULT_MAX_PASSWORD_LENGTH,
  DEFAULT_MIN_PASSWORD_LENGTH,
} from "../constants/user.constants.js";
import type { AuthModuleEmailAndPasswordOptions } from "../interfaces/auth-module-email-and-password-options.interface.js";
import { isEnvTrue } from "./is-env-true.util.js";

/**
 * Resolves email and password enablement, verification, sign-up, and password length defaults
 * from `ConfigService` and explicit options.
 * @param configService - Nest Boot ConfigService instance.
 * @param disableSignUp - Whether global provider-based registration is disabled.
 * @param options - Explicit email and password options, if provided.
 * @returns Email and password options with `ConfigService` overrides and defaults applied.
 */
export function resolveEmailAndPasswordOptions(
  configService: ConfigService,
  disableSignUp: boolean,
  options?: AuthModuleEmailAndPasswordOptions,
): AuthModuleEmailAndPasswordOptions {
  const rawEnabled = configService.get<string | boolean>("AUTH_EMAIL_ENABLED");
  const rawRequireVerification = configService.get<string | boolean>(
    "AUTH_EMAIL_REQUIRE_VERIFICATION",
  );
  const hasEnabledEnv = rawEnabled !== undefined;
  const hasRequireVerificationEnv = rawRequireVerification !== undefined;
  const shouldDisableSignUp =
    disableSignUp || isEnvTrue(configService, "AUTH_EMAIL_DISABLE_SIGN_UP");
  const enabled = hasEnabledEnv
    ? rawEnabled !== false && rawEnabled !== "false"
    : (options?.enabled ?? true);
  const requireEmailVerification = hasRequireVerificationEnv
    ? rawRequireVerification !== false && rawRequireVerification !== "false"
    : (options?.requireEmailVerification ?? true);

  return {
    ...options,
    enabled,
    requireEmailVerification,
    minPasswordLength:
      options?.minPasswordLength ?? DEFAULT_MIN_PASSWORD_LENGTH,
    maxPasswordLength:
      options?.maxPasswordLength ?? DEFAULT_MAX_PASSWORD_LENGTH,
    disableSignUp: shouldDisableSignUp || options?.disableSignUp === true,
  };
}
