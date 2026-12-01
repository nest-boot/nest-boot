import { BadRequestException } from "@nestjs/common";

import type { AuthModuleRoles } from "../types/auth-module-roles.type.js";

/**
 * Validates and normalizes one or more assigned role names.
 * @param value - Value to inspect or transform.
 * @param roles - Role names and their associated permissions.
 * @returns Validated role names.
 */
export function normalizeAuthRoles(
  value: string | readonly string[],
  roles: AuthModuleRoles,
): string[] {
  const normalized = [value]
    .flat()
    .flatMap((role) => role.split(","))
    .map((role) => role.trim())
    .filter(Boolean)
    .filter((role, index, values) => values.indexOf(role) === index);

  if (normalized.length === 0) {
    throw new BadRequestException("At least one role is required");
  }

  const unknownRoles = normalized.filter((role) => !Object.hasOwn(roles, role));
  if (unknownRoles.length > 0) {
    throw new BadRequestException(
      `Unknown role${unknownRoles.length === 1 ? "" : "s"}: ${unknownRoles.join(", ")}`,
    );
  }

  return normalized;
}
