import { BadRequestException } from "@nestjs/common";

import {
  DEFAULT_MAX_PASSWORD_LENGTH,
  DEFAULT_MIN_PASSWORD_LENGTH,
} from "../constants/user.constants.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Validates that a credential password satisfies the configured length policy.
 * @param options - Authentication module configuration.
 * @param password - Plaintext password to validate.
 */
export function assertCredentialPasswordLength(
  options: AuthModuleOptions,
  password: string,
): void {
  const minimum =
    options.emailAndPassword?.minPasswordLength ?? DEFAULT_MIN_PASSWORD_LENGTH;
  const maximum =
    options.emailAndPassword?.maxPasswordLength ?? DEFAULT_MAX_PASSWORD_LENGTH;

  if (password.length < minimum) {
    throw new BadRequestException(
      `Password must contain at least ${String(minimum)} characters`,
    );
  }
  if (password.length > maximum) {
    throw new BadRequestException(
      `Password must contain at most ${String(maximum)} characters`,
    );
  }
}
