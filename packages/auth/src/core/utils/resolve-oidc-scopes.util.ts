import type { ConfigService } from "@nest-boot/config";

/**
 * Returns nonempty OIDC scopes parsed from `ConfigService` or defaults.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Nonempty OIDC scopes parsed from `ConfigService` or defaults.
 */
export function resolveOidcScopes(configService: ConfigService): string[] {
  return (
    configService.get<string>("AUTH_OIDC_SCOPES") ?? "openid,profile,email"
  )
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
}
