import {
  defineEntity,
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  type ManyToOneOptions,
  MetadataStorage,
  type Opt,
  type PolicyCallback,
  type PolicyDef,
  type Ref,
  ReferenceKind,
  t,
  type TriggerDef,
} from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import { BaseEntity } from "../entities/base.entity.js";
import type { MixinTenantOptions } from "../interfaces/mixin-tenant-options.interface.js";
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

let mixinSequence = 0;

/**
 * Normalizes a MikroORM property type into a supported SQL tenant cast type.
 * @param rawType - Raw MikroORM property type token or string.
 * @returns Normalized SQL cast type, or `undefined` if unsupported.
 */
function normalizeTenantColumnType(
  rawType: unknown,
): TenantColumnType | undefined {
  if (rawType === t.uuid || rawType === "uuid") {
    return "uuid";
  }
  if (
    rawType === t.integer ||
    rawType === "integer" ||
    rawType === "int" ||
    rawType === "number"
  ) {
    return "integer";
  }
  if (rawType === t.bigint || rawType === "bigint") {
    return "bigint";
  }
  if (
    rawType === t.text ||
    rawType === t.string ||
    rawType === "text" ||
    rawType === "string"
  ) {
    return "text";
  }
  return undefined;
}

/**
 * Collects unique primary key properties from a target entity's metadata chain
 * and returns the inferred SQL cast type for a single-column primary key.
 * @param target - Tenant entity constructor.
 * @param explicitType - Optional caller-supplied SQL cast type.
 * @returns Resolved SQL cast type.
 */
function resolveEntityPrimaryKeyType(
  target: EntityCtor<object>,
  explicitType?: TenantColumnType,
): TenantColumnType {
  const primaryKeys = new Map<string, EntityMetadata["properties"][string]>();
  let current: unknown = target;

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype
  ) {
    const schemaMeta = EntitySchema.REGISTRY.get(current)?.meta;
    const decoratorMeta = Object.hasOwn(current, MetadataStorage.META_SYMBOL)
      ? (current as unknown as Record<symbol, EntityMetadata | undefined>)[
          MetadataStorage.META_SYMBOL
        ]
      : undefined;

    for (const meta of [schemaMeta, decoratorMeta]) {
      if (!meta) {
        continue;
      }
      for (const [propName, prop] of Object.entries(meta.properties)) {
        if (prop.primary && !primaryKeys.has(propName)) {
          primaryKeys.set(propName, prop);
        }
      }
    }

    current = Object.getPrototypeOf(current);
  }

  if (primaryKeys.size > 1) {
    throw new TypeError(
      `mixinTenant does not support composite primary keys on ${target.name || "tenant entity"}`,
    );
  }

  if (explicitType) {
    return explicitType;
  }

  const [pk] = primaryKeys.values();
  const inferred = pk
    ? normalizeTenantColumnType(
        (pk as { columnType?: string }).columnType ??
          pk.columnTypes?.[0] ??
          pk.customType ??
          pk.type,
      )
    : undefined;
  if (inferred) {
    return inferred;
  }

  throw new TypeError(
    `Unable to infer tenant columnType from ${target.name || "tenant entity"} primary key; pass property.columnType explicitly`,
  );
}

/**
 * Builds the SQL expression reading the active tenant identifier from PostgreSQL session state.
 * @param variable - Validated PostgreSQL session variable name.
 * @param columnType - SQL cast applied to `current_setting(...)`.
 * @returns Fail-closed SQL expression returning `NULL` when unset.
 */
function buildSessionSettingExpression(
  variable: string,
  columnType: TenantColumnType,
): string {
  return `nullif(current_setting('${variable}', true), '')::${columnType}`;
}

/**
 * Builds the PostgreSQL-canonical `DEFAULT` expression so schema introspection
 * matches entity metadata without spurious diffs.
 * @param variable - Validated PostgreSQL session variable name.
 * @param columnType - SQL cast applied to `current_setting(...)`.
 * @returns Canonical PostgreSQL default expression.
 */
function buildSessionDefaultExpression(
  variable: string,
  columnType: TenantColumnType,
): string {
  const base = `NULLIF(current_setting('${variable}'::text, true), ''::text)`;
  return columnType === "text" ? base : `(${base})::${columnType}`;
}

/**
 * Builds a `BEFORE INSERT` trigger that fills the tenant column from PostgreSQL
 * session state when `NULL`, ensuring auto-fill also works when shared
 * composite foreign keys omit the column `DEFAULT` in generated DDL.
 * @param propertyName - Entity property name mapped to the tenant column.
 * @param resolveDefaultExpression - Lazily resolves the SQL expression used when the tenant column is NULL.
 * @returns Native MikroORM trigger definition.
 */
function buildTenantTrigger(
  propertyName: string,
  resolveDefaultExpression: () => string,
): TriggerDef<Record<string, unknown>> {
  return {
    name: `set_${propertyName}`,
    timing: "before",
    events: ["insert"],
    body: (columns) => {
      if (
        !Object.hasOwn(columns, propertyName) ||
        typeof columns[propertyName] !== "string" ||
        !columns[propertyName]
      ) {
        throw new TypeError(
          `Tenant trigger requires a mapped column for property: ${propertyName}`,
        );
      }
      const column = columns[propertyName].replaceAll('"', '""');
      return `if new."${column}" is null then new."${column}" := ${resolveDefaultExpression()}; end if; return new;`;
    },
  };
}

/**
 * Checks whether an abstract ancestor of `base` already defines a permissive
 * RLS policy covering `command` and overlapping `roles`.
 * @param base - Base entity constructor to inspect.
 * @param command - Target policy command being added.
 * @param roles - Target policy roles being added.
 * @returns `true` if a covering permissive policy is inherited.
 */
function hasInheritedPermissivePolicy(
  base: EntityCtor<object>,
  command: NonNullable<PolicyDef["command"]>,
  roles: readonly string[],
): boolean {
  let current: unknown = base;

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype
  ) {
    const schemaMeta = EntitySchema.REGISTRY.get(current)?.meta;
    const decoratorMeta = Object.hasOwn(current, MetadataStorage.META_SYMBOL)
      ? (current as unknown as Record<symbol, EntityMetadata | undefined>)[
          MetadataStorage.META_SYMBOL
        ]
      : undefined;

    for (const meta of [schemaMeta, decoratorMeta]) {
      if (!meta?.abstract) {
        continue;
      }
      if (
        meta.policies?.some((policy) => {
          if ((policy.type ?? "permissive") !== "permissive") {
            return false;
          }
          const inheritedCommand = policy.command ?? "all";
          const coversCommand =
            inheritedCommand === "all" || inheritedCommand === command;
          if (!coversCommand) {
            return false;
          }
          const inheritedRoles = policy.roles ?? [];
          return (
            inheritedRoles.length === 0 ||
            roles.some((role) => inheritedRoles.includes(role))
          );
        })
      ) {
        return true;
      }
    }

    current = Object.getPrototypeOf(current);
  }

  return false;
}

/**
 * Builds a fail-closed native PostgreSQL RLS policy comparing the tenant column
 * against a session variable.
 * @param propertyName - Entity property name mapped to the tenant column.
 * @param resolveColumnType - Lazily resolves the SQL cast type for `current_setting(...)`.
 * @param defaultType - Default policy type when `options.type` is not specified.
 * @param options - Optional policy overrides.
 * @returns Native MikroORM policy definition.
 */
function buildTenantPolicy(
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
    return `"${column}" = ${buildSessionSettingExpression(variable, columnType)}`;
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

type TenantPropertyValue<
  TTenant extends object,
  TPolicy,
> = false extends TPolicy ? Ref<TTenant> : Opt<Ref<TTenant>>;

/**
 * Adds a `ManyToOne` tenant relation with session-backed default, composite
 * unique `(tenant, id)` constraint, and native PostgreSQL RLS policy on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Tenant entity, `ManyToOne` property options, decorators, and RLS policy options.
 * @returns An abstract entity class extending `base` with the tenant relation.
 */
export function mixinTenant<
  TBase extends EntityCtor<BaseEntity>,
  TTenant extends object,
  TProperty extends string = "tenant",
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options: MixinTenantOptions<TTenant, TProperty> & { policy?: TPolicy },
): EntityCtor<
  InstanceType<TBase> & Record<TProperty, TenantPropertyValue<TTenant, TPolicy>>
> {
  if (
    typeof base !== "function" ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      "mixinTenant requires a base class extending BaseEntity",
    );
  }
  if (!options) {
    throw new TypeError(
      "mixinTenant requires an options object with property.entity",
    );
  }
  const { decorators } = options;
  const {
    entity,
    name: rawPropertyName,
    ...relationOptions
  } = options.property as Omit<
    ManyToOneOptions<object, TTenant>,
    "entity" | "name" | "ref"
  > & {
    entity: () => EntityCtor<TTenant>;
    name?: string;
  };
  const propertyName = rawPropertyName ?? "tenant";

  if (!propertyName.trim()) {
    throw new TypeError("Tenant property name must not be empty");
  }
  if (relationOptions.nullable) {
    throw new TypeError(
      "mixinTenant does not support nullable tenant relations",
    );
  }
  if (relationOptions.mapToPk) {
    throw new TypeError("mixinTenant does not support mapToPk");
  }
  if (relationOptions.targetKey !== undefined) {
    throw new TypeError("mixinTenant does not support targetKey");
  }
  if (
    (relationOptions.joinColumns && relationOptions.joinColumns.length > 1) ||
    (relationOptions.fieldNames && relationOptions.fieldNames.length > 1)
  ) {
    throw new TypeError("mixinTenant requires a single-column tenant key");
  }
  if (relationOptions.index !== undefined) {
    throw new TypeError(
      "mixinTenant manages the tenant index via UNIQUE (tenant, id) and does not support index",
    );
  }
  if (relationOptions.unique !== undefined) {
    throw new TypeError(
      "mixinTenant does not support property.unique; declare @Unique({ properties: [tenant] }) on the entity instead",
    );
  }

  const explicitType = normalizeTenantColumnType(relationOptions.columnType);
  let cachedColumnType: TenantColumnType | undefined;
  const resolveColumnType = (): TenantColumnType =>
    (cachedColumnType ??= resolveEntityPrimaryKeyType(entity(), explicitType));

  const policyOptions: TenantPolicyOptions | undefined =
    options.policy === false ? undefined : (options.policy ?? {});
  const variable = policyOptions
    ? (policyOptions.variable ?? DEFAULT_TENANT_VARIABLE)
    : undefined;

  const defaultPolicyType: NonNullable<PolicyDef["type"]> =
    policyOptions &&
    hasInheritedPermissivePolicy(
      base,
      policyOptions.command ?? "all",
      policyOptions.roles ?? ["authenticated"],
    )
      ? "restrictive"
      : "permissive";
  const policies = policyOptions
    ? [
        buildTenantPolicy(
          propertyName,
          resolveColumnType,
          defaultPolicyType,
          policyOptions,
        ),
      ]
    : [];
  const customDefaultRaw = relationOptions.defaultRaw;
  const triggers =
    customDefaultRaw !== undefined
      ? [
          buildTenantTrigger(propertyName, () =>
            typeof customDefaultRaw === "string"
              ? customDefaultRaw
              : customDefaultRaw.sql,
          ),
        ]
      : variable
        ? [
            buildTenantTrigger(propertyName, () =>
              buildSessionSettingExpression(variable, resolveColumnType()),
            ),
          ]
        : [];
  const baseName = `${base.name}WithTenant`;
  const schema = defineEntity({
    name: `${baseName}_${String(++mixinSequence)}`,
    abstract: true,
    extends: base,
    properties: {
      [propertyName]: () => {
        const defaultRaw =
          relationOptions.defaultRaw ??
          (variable
            ? buildSessionDefaultExpression(variable, resolveColumnType())
            : undefined);
        return {
          kind: ReferenceKind.MANY_TO_ONE,
          entity,
          ref: true,
          deleteRule: "cascade",
          ...relationOptions,
          ...(defaultRaw !== undefined ? { defaultRaw } : {}),
        };
      },
    } as Record<string, any>,
    uniques: [{ properties: [propertyName, "id"] }],
    ...(policies.length > 0 ? { policies } : {}),
    ...(triggers.length > 0 ? { triggers } : {}),
  });

  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  for (const decorator of decorators ?? []) {
    decorator(schema.class.prototype as object, propertyName);
  }

  return schema.class as EntityCtor<
    InstanceType<TBase> &
      Record<TProperty, TenantPropertyValue<TTenant, TPolicy>>
  >;
}
