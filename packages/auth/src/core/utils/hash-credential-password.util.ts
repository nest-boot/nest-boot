import type { HashService } from "@nest-boot/hash";

import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Hashes a credential password using the configured custom hasher or HashService.
 * @param options - Authentication module configuration.
 * @param hashService - Default password hashing service.
 * @param password - Plaintext password to hash.
 * @returns Hashed credential password.
 */
export async function hashCredentialPassword(
  options: AuthModuleOptions,
  hashService: HashService,
  password: string,
): Promise<string> {
  return await (
    options.emailAndPassword?.password?.hash ??
    ((value: string) => hashService.hash(value))
  )(password);
}
