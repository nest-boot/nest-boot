import type { PolicyCallback, PolicyDef } from "@mikro-orm/core";

import type { TenantPolicyOptions } from "../interfaces/tenant-policy-options.interface.js";
import type { TenantColumnType } from "../types/tenant-column-type.type.js";

const DEFAULT_TENANT_VARIABLE = "app.tenant.id";

const SESSION_VARIABLE_PATTERN =
  /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)+$/;

/**
 * Builds a fail-closed native PostgreSQL RLS policy comparing the tenant column
 * against a session variable across all commands for the `authenticated` role.
 * @param propertyName - Entity property name mapped to the tenant column.
 * @param resolveColumnType - Lazily resolves the SQL cast type for `current_setting(...)`.
 * @param type - Policy combination mode (`"permissive"` or `"restrictive"`).
 * @param options - Optional policy configuration.
 * @returns Native MikroORM policy definition.
 */
export function buildTenantPolicy(
  propertyName: string,
  resolveColumnType: () => TenantColumnType,
  type: NonNullable<PolicyDef["type"]>,
  options: TenantPolicyOptions = {},
): PolicyDef {
  const variable = options.variable ?? DEFAULT_TENANT_VARIABLE;

  if (!SESSION_VARIABLE_PATTERN.test(variable)) {
    throw new TypeError(`Invalid tenant policy session variable: ${variable}`);
  }

  const matchesTenant: PolicyCallback<Record<string, unknown>> = (columns) => {
    if (
      !Object.hasOwn(columns, propertyName) ||
      typeof columns[propertyName] !== "string" ||
      !columns[propertyName]
    ) {
      throw new TypeError(
        `Tenant policy requires a mapped column for property: ${propertyName}`,
      );
    }
    const column = columns[propertyName].replaceAll('"', '""');
    const columnType = resolveColumnType();
    return `"${column}" = nullif(current_setting('${variable}', true), '')::${columnType}`;
  };

  return {
    type,
    command: "all",
    roles: ["authenticated"],
    using: matchesTenant,
    check: matchesTenant,
  };
}
