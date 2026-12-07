import type { ConfigService } from "@nest-boot/config";

/**
 * Returns whether the configuration variable is `true` or the string `"true"`.
 * @param configService - Nest Boot ConfigService instance.
 * @param name - Name used to identify the resource.
 * @returns Whether the configuration variable is `true` or `"true"`.
 */
export function isEnvTrue(configService: ConfigService, name: string): boolean {
  const value = configService.get<string | boolean>(name);
  return value === true || value === "true";
}
