import { BadRequestException } from "@nestjs/common";

/**
 * Validates permission values by exact, case-sensitive catalog membership.
 * @param value - Value to inspect or transform.
 * @param availablePermissions - Permission names available in the current catalog.
 * @param label - Label used in validation errors.
 * @returns Validated permission names.
 */
export function normalizeAuthPermissions(
  value: readonly string[],
  availablePermissions: readonly string[],
  label: string,
): string[] {
  if (
    !Array.isArray(value) ||
    value.some(
      (permission) =>
        typeof permission !== "string" ||
        permission.length === 0 ||
        permission.trim() !== permission,
    )
  ) {
    throw new BadRequestException(
      `${label} permissions must contain non-empty strings`,
    );
  }

  const duplicatePermissions = [
    ...new Set(
      value.filter((permission, index) => value.indexOf(permission) !== index),
    ),
  ];
  if (duplicatePermissions.length > 0) {
    throw new BadRequestException(
      `${label} contains duplicate permissions: ${duplicatePermissions.join(", ")}`,
    );
  }

  const availablePermissionSet = new Set(availablePermissions);
  const unknownPermissions = value.filter(
    (permission) => !availablePermissionSet.has(permission),
  );
  if (unknownPermissions.length > 0) {
    throw new BadRequestException(
      `${label} contains unknown permissions: ${unknownPermissions.join(", ")}`,
    );
  }

  return [...value];
}
