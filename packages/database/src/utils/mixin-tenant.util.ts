import {
  defineEntity,
  type EntityCtor,
  type ManyToOneOptions,
  type Opt,
  type PolicyCallback,
  type PolicyDef,
  type Ref,
  ReferenceKind,
  type TriggerDef,
} from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import { BaseEntity } from "../entities/base.entity.js";
import type { MixinTenantOptions } from "../interfaces/mixin-tenant-options.interface.js";
import type { TenantPolicyOptions } from "../interfaces/tenant-policy-options.interface.js";
import type { TenantColumnType } from "../types/tenant-column-type.type.js";
import { hasInheritedPermissivePolicy } from "./has-inherited-permissive-policy.util.js";
import { resolveEntityPrimaryKeyType } from "./resolve-entity-primary-key-type.util.js";

const DEFAULT_TENANT_VARIABLE = "app.tenant.id";

const SESSION_VARIABLE_PATTERN =
  /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)+$/;

let mixinSequence = 0;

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
  TPolicy extends boolean | TenantPolicyOptions | undefined = undefined,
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
    (relationOptions.fieldNames && relationOptions.fieldNames.length > 1) ||
    relationOptions.columnTypes !== undefined
  ) {
    throw new TypeError(
      "mixinTenant requires a single-column tenant key; use columnType instead of columnTypes",
    );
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
  if (
    relationOptions.default !== undefined ||
    relationOptions.defaultRaw !== undefined
  ) {
    throw new TypeError(
      "mixinTenant manages the session-backed default automatically and does not support default or defaultRaw",
    );
  }

  const variable =
    options.policy === false
      ? undefined
      : typeof options.policy === "object"
        ? (options.policy.variable ?? DEFAULT_TENANT_VARIABLE)
        : DEFAULT_TENANT_VARIABLE;

  if (variable !== undefined && !SESSION_VARIABLE_PATTERN.test(variable)) {
    throw new TypeError(`Invalid tenant policy session variable: ${variable}`);
  }

  let cachedColumnType: TenantColumnType | undefined;
  const resolveColumnType = (): TenantColumnType =>
    (cachedColumnType ??= resolveEntityPrimaryKeyType(
      entity(),
      relationOptions.columnType,
    ));

  const resolveMappedColumn = (columns: Record<string, unknown>): string => {
    const column = columns[propertyName];
    if (
      !Object.hasOwn(columns, propertyName) ||
      typeof column !== "string" ||
      !column
    ) {
      throw new TypeError(
        `Tenant mixin requires a mapped column for property: ${propertyName}`,
      );
    }
    return column.replaceAll('"', '""');
  };

  let policies: PolicyDef[] | undefined;
  let triggers: TriggerDef<Record<string, unknown>>[] | undefined;

  if (variable !== undefined) {
    const settingSql = (): string =>
      `nullif(current_setting('${variable}', true), '')::${resolveColumnType()}`;
    const matchesTenant: PolicyCallback<Record<string, unknown>> = (columns) =>
      `"${resolveMappedColumn(columns)}" = ${settingSql()}`;

    policies = [
      {
        type: hasInheritedPermissivePolicy(base) ? "restrictive" : "permissive",
        command: "all",
        roles: ["authenticated"],
        using: matchesTenant,
        check: matchesTenant,
      },
    ];
    triggers = [
      {
        name: `set_${propertyName}`,
        timing: "before",
        events: ["insert"],
        body: (columns) => {
          const column = resolveMappedColumn(columns);
          return `if new."${column}" is null then new."${column}" := ${settingSql()}; end if; return new;`;
        },
      },
    ];
  }

  const schema = defineEntity({
    name: `${base.name}WithTenant_${String(++mixinSequence)}`,
    abstract: true,
    extends: base,
    properties: {
      [propertyName]: () => {
        const defaultRaw =
          variable !== undefined
            ? (() => {
                const columnType = resolveColumnType();
                const setting = `NULLIF(current_setting('${variable}'::text, true), ''::text)`;
                return columnType === "text"
                  ? setting
                  : `(${setting})::${columnType}`;
              })()
            : undefined;
        return {
          kind: ReferenceKind.MANY_TO_ONE,
          entity,
          ref: true,
          deleteRule: "cascade",
          ...relationOptions,
          ...(defaultRaw !== undefined ? { defaultRaw, returning: true } : {}),
        };
      },
    } as Record<string, any>,
    uniques: [{ properties: [propertyName, "id"] }],
    ...(policies ? { policies } : {}),
    ...(triggers ? { triggers } : {}),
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
