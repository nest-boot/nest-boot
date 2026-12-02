import { ForbiddenException } from "@nestjs/common";

/**
 * Shared subset check for configured, owner, and credential permission ceilings.
 * @param requested - Requested grants to validate.
 * @param allowed - Permissions the caller may grant.
 * @param message - Message to log.
 * @internal
 */
export function assertPermissionCeiling(
  requested: readonly string[],
  allowed: readonly string[],
  message: string,
): void {
  const permissions = new Set(allowed);
  const excessive = requested.filter(
    (permission) => !permissions.has(permission),
  );
  if (excessive.length) {
    throw new ForbiddenException(`${message}: ${excessive.join(", ")}`);
  }
}
