import {
  defineEntity,
  type EntityCtor,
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
import type { TenantReferentialAction } from "../types/tenant-referential-action.type.js";
import { hasInheritedPermissivePolicy } from "./has-inherited-permissive-policy.util.js";

const DEFAULT_TENANT_VARIABLE = "app.tenant.id";

const SESSION_VARIABLE_PATTERN =
  /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)+$/;

const VALID_REFERENTIAL_ACTIONS = new Set<string>([
  "cascade",
  "no action",
  "restrict",
]);

let mixinSequence = 0;

type TenantPropertyValue<
  TTenant extends BaseEntity,
  TPolicy,
> = false extends TPolicy ? Ref<TTenant> : Opt<Ref<TTenant>>;

/**
 * Adds a `ManyToOne` tenant relation with session-backed UUID default, composite
 * unique `(tenant, id)` constraint, and native PostgreSQL RLS policy on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Tenant entity, `ManyToOne` property options, decorators, and RLS policy options.
 * @returns An abstract entity class extending `base` with the tenant relation.
 */
export function mixinTenant<
  TBase extends EntityCtor<BaseEntity>,
  TTenant extends BaseEntity,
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
  if (!options?.property?.entity) {
    throw new TypeError(
      "mixinTenant requires an options object with property.entity",
    );
  }

  const { decorators } = options;
  const {
    entity,
    name: rawPropertyName,
    deleteRule = "cascade",
    updateRule,
    createForeignKeyConstraint,
    deferMode,
    foreignKeyName,
    hidden,
    lazy,
    comment,
  } = options.property;
  const propertyName = rawPropertyName ?? "tenant";

  if (!propertyName.trim()) {
    throw new TypeError("Tenant property name must not be empty");
  }

  for (const [ruleName, ruleValue] of [
    ["deleteRule", deleteRule],
    ["updateRule", updateRule],
  ] as const) {
    if (
      ruleValue !== undefined &&
      !VALID_REFERENTIAL_ACTIONS.has(ruleValue.trim().toLowerCase())
    ) {
      throw new TypeError(
        `mixinTenant does not support ${ruleName}: '${ruleValue}'`,
      );
    }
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
    const settingSql = `nullif(current_setting('${variable}', true), '')::uuid`;
    const matchesTenant: PolicyCallback<Record<string, unknown>> = (columns) =>
      `"${resolveMappedColumn(columns)}" = ${settingSql}`;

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
          return `if new."${column}" is null then new."${column}" := ${settingSql}; end if; return new;`;
        },
      },
    ];
  }

  const defaultRaw =
    variable !== undefined
      ? `(NULLIF(current_setting('${variable}'::text, true), ''::text))::uuid`
      : undefined;
  const normalizedDeleteRule = deleteRule
    .trim()
    .toLowerCase() as TenantReferentialAction;
  const normalizedUpdateRule =
    updateRule !== undefined
      ? (updateRule.trim().toLowerCase() as TenantReferentialAction)
      : undefined;

  const schema = defineEntity({
    name: `${base.name}WithTenant_${String(++mixinSequence)}`,
    abstract: true,
    extends: base,
    properties: {
      [propertyName]: () => {
        const target = entity();
        if (
          typeof target !== "function" ||
          (target !== BaseEntity && !(target.prototype instanceof BaseEntity))
        ) {
          throw new TypeError(
            "mixinTenant requires a tenant entity extending BaseEntity",
          );
        }
        return {
          kind: ReferenceKind.MANY_TO_ONE,
          entity,
          ref: true,
          deleteRule: normalizedDeleteRule,
          ...(normalizedUpdateRule !== undefined
            ? { updateRule: normalizedUpdateRule }
            : {}),
          ...(createForeignKeyConstraint !== undefined
            ? { createForeignKeyConstraint }
            : {}),
          ...(deferMode !== undefined ? { deferMode } : {}),
          ...(foreignKeyName !== undefined ? { foreignKeyName } : {}),
          ...(hidden !== undefined ? { hidden } : {}),
          ...(lazy !== undefined ? { lazy } : {}),
          ...(comment !== undefined ? { comment } : {}),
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
