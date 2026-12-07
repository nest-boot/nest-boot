import type { ConfigService } from "@nest-boot/config";

import { RequiredOidcEnvName } from "../types/required-oidc-env-name.type.js";

/**
 * Returns nonempty value of the required OIDC setting.
 * @param configService - Nest Boot ConfigService instance.
 * @param name - Name used to identify the resource.
 * @returns Nonempty value of the required OIDC setting.
 */
export function resolveRequiredOidcEnv(
  configService: ConfigService,
  name: RequiredOidcEnvName,
): string {
  const value = configService.get<string>(name);

  if (!value) {
    throw new Error(
      `${name} is required when OIDC auth is configured.\n` +
        `Set ${name} environment variable, or set AUTH_OIDC_ENABLED=false to disable OIDC auth.`,
    );
  }

  return value;
}
