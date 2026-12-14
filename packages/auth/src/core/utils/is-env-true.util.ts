import type { ConfigService } from "@nest-boot/config";

/**
 * Returns whether the configuration variable is the string `"true"`.
 * @param configService - Nest Boot ConfigService instance.
 * @param name - Name used to identify the resource.
 * @returns Whether the configuration variable is the string `"true"`.
 */
export function isEnvTrue(configService: ConfigService, name: string): boolean {
  return configService.get(name) === "true";
}
