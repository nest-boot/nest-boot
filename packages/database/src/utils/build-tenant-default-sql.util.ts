import type { PrimaryKeyType } from "../types/primary-key-type.type.js";

/**
 * @param variable - Validated tenant session variable.
 * @param type - SQL type of the referenced ID.
 * @returns The tenant column default.
 */
export function buildTenantDefaultSql(
  variable: string,
  type: PrimaryKeyType,
): string {
  return `(NULLIF(current_setting('${variable}'::text, true), ''::text))::${type}`;
}
