import {
  defineEntity,
  type EntityCtor,
  type ManyToOneOptions,
  type Opt,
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
import { buildTenantPolicy } from "./build-tenant-policy.util.js";
import { hasInheritedPermissivePolicy } from "./has-inherited-permissive-policy.util.js";
import { normalizeTenantColumnType } from "./normalize-tenant-column-type.util.js";
import { resolveEntityPrimaryKeyType } from "./resolve-entity-primary-key-type.util.js";

const DEFAULT_TENANT_VARIABLE = "app.tenant.id";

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

  const createTrigger = (
    resolveDefaultExpression: () => string,
  ): TriggerDef<Record<string, unknown>> => ({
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
  });

  const customDefaultRaw = relationOptions.defaultRaw;
  const triggers =
    customDefaultRaw !== undefined
      ? [
          createTrigger(() =>
            typeof customDefaultRaw === "string"
              ? customDefaultRaw
              : customDefaultRaw.sql,
          ),
        ]
      : variable
        ? [
            createTrigger(
              () =>
                `nullif(current_setting('${variable}', true), '')::${resolveColumnType()}`,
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
            ? (() => {
                const columnType = resolveColumnType();
                const setting = `NULLIF(current_setting('${variable}'::text, true), ''::text)`;
                return columnType === "text"
                  ? setting
                  : `(${setting})::${columnType}`;
              })()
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
