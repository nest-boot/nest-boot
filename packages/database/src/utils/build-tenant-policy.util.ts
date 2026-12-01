import type { PolicyCallback, PolicyDef } from "@mikro-orm/core";

import type { TenantPolicyOptions } from "../interfaces/tenant-policy-options.interface.js";
import type { TenantColumnType } from "../types/tenant-column-type.type.js";

const DEFAULT_TENANT_VARIABLE = "app.tenant.id";

const VALID_COMMANDS = new Set<NonNullable<PolicyDef["command"]>>([
  "all",
  "select",
  "insert",
  "update",
  "delete",
]);

const VALID_POLICY_TYPES = new Set<NonNullable<PolicyDef["type"]>>([
  "permissive",
  "restrictive",
]);

const SESSION_VARIABLE_PATTERN =
  /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)+$/;

/**
 * Builds a fail-closed native PostgreSQL RLS policy comparing the tenant column
 * against a session variable.
 * @param propertyName - Entity property name mapped to the tenant column.
 * @param resolveColumnType - Lazily resolves the SQL cast type for `current_setting(...)`.
 * @param defaultType - Default policy type when `options.type` is not specified.
 * @param options - Optional policy overrides.
 * @returns Native MikroORM policy definition.
 */
export function buildTenantPolicy(
  propertyName: string,
  resolveColumnType: () => TenantColumnType,
  defaultType: NonNullable<PolicyDef["type"]>,
  options: TenantPolicyOptions = {},
): PolicyDef {
  const variable = options.variable ?? DEFAULT_TENANT_VARIABLE;
  const roles = [...(options.roles ?? ["authenticated"])];
  const type = options.type ?? defaultType;
  const command = options.command ?? "all";

  if (!SESSION_VARIABLE_PATTERN.test(variable)) {
    throw new TypeError(`Invalid tenant policy session variable: ${variable}`);
  }
  if (!VALID_COMMANDS.has(command)) {
    throw new TypeError(`Unsupported tenant policy command: ${command}`);
  }
  if (!VALID_POLICY_TYPES.has(type)) {
    throw new TypeError(`Unsupported tenant policy type: ${type}`);
  }
  if (!roles.length || roles.some((role) => !role.trim())) {
    throw new TypeError("Tenant policy roles must not be empty");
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
    ...(options.name !== undefined ? { name: options.name } : {}),
    type,
    command,
    roles,
    ...(command !== "insert" ? { using: matchesTenant } : {}),
    ...(command === "all" || command === "insert" || command === "update"
      ? { check: matchesTenant }
      : {}),
  };
}
