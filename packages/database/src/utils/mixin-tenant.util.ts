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

import { RESOURCE_OWNER_TYPE } from "../database.constants.js";
import { BaseEntity } from "../entities/base.entity.js";
import type { MixinTenantOptions } from "../interfaces/mixin-tenant-options.interface.js";
import type { TenantPolicyOptions } from "../interfaces/tenant-policy-options.interface.js";
import type { TenantReferentialAction } from "../types/tenant-referential-action.type.js";
import { assertAbstractBaseEntity } from "./assert-abstract-base-entity.util.js";
import { hasInheritedPermissivePolicy } from "./has-inherited-permissive-policy.util.js";
import { primaryKeySql, tenantDefaults } from "./primary-key-sql.util.js";

const DEFAULT_TENANT_VARIABLE = "app.tenant.id";

const SESSION_VARIABLE_PATTERN =
  /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)+$/;

const VALID_REFERENTIAL_ACTIONS = new Set<string>([
  "cascade",
  "no action",
  "restrict",
]);

let mixinSequence = 0;

type TenantDeleteRule = TenantReferentialAction | "set null";

type TenantPropertyValue<
  TTenant extends BaseEntity,
  TPolicy,
  TNullable,
> = true extends TNullable
  ? Ref<TTenant> | null
  : false extends TPolicy
    ? Ref<TTenant>
    : Opt<Ref<TTenant>>;

/**
 * Adds a `ManyToOne` tenant relation with session-backed ID default, composite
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
  TNullable extends boolean | undefined = undefined,
>(
  base: TBase,
  options: MixinTenantOptions<TTenant, TProperty, TNullable> & {
    policy?: TPolicy;
  },
): EntityCtor<
  InstanceType<TBase> &
    Record<TProperty, TenantPropertyValue<TTenant, TPolicy, TNullable>>
> {
  assertAbstractBaseEntity(base, "mixinTenant");
  if (!options?.property?.entity) {
    throw new TypeError(
      "mixinTenant requires an options object with property.entity",
    );
  }

  const { decorators } = options;
  const {
    entity,
    name: rawPropertyName,
    nullable,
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

  if (nullable !== undefined && typeof nullable !== "boolean") {
    throw new TypeError("mixinTenant property.nullable must be a boolean");
  }

  const normalizedDeleteRuleValue = deleteRule.trim().toLowerCase();
  if (normalizedDeleteRuleValue === "set null") {
    if (nullable !== true) {
      throw new TypeError(
        "mixinTenant does not support deleteRule: 'set null' unless property.nullable is true",
      );
    }
  } else if (!VALID_REFERENTIAL_ACTIONS.has(normalizedDeleteRuleValue)) {
    throw new TypeError(
      `mixinTenant does not support deleteRule: '${deleteRule}'`,
    );
  }

  if (
    updateRule !== undefined &&
    !VALID_REFERENTIAL_ACTIONS.has(updateRule.trim().toLowerCase())
  ) {
    throw new TypeError(
      `mixinTenant does not support updateRule: '${updateRule}'`,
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
    const settingSql = (type: string) =>
      `nullif(current_setting('${variable}', true), '')::${type}`;
    const matchesTenant: PolicyCallback<Record<string, unknown>> =
      primaryKeySql(
        entity,
        (columns, type) =>
          `"${resolveMappedColumn(columns)}" = ${settingSql(type)}`,
      );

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
        body: primaryKeySql(entity, (columns, type) => {
          const column = resolveMappedColumn(columns);
          return `if new."${column}" is null then new."${column}" := ${settingSql(type)}; end if; return new;`;
        }),
      },
    ];
  }

  const defaultRaw = (variable: string, type: string) =>
    `(NULLIF(current_setting('${variable}'::text, true), ''::text))::${type}`;
  const normalizedDeleteRule = normalizedDeleteRuleValue as TenantDeleteRule;
  const normalizedUpdateRule =
    updateRule !== undefined
      ? (updateRule.trim().toLowerCase() as TenantReferentialAction)
      : undefined;

  const className = `${base.name}WithTenant_${String(++mixinSequence)}`;
  const schema = defineEntity({
    name: className,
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
          ...(nullable !== undefined ? { nullable } : {}),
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
          ...(variable !== undefined
            ? {
                defaultRaw: defaultRaw(variable, "uuid"),
                returning: true,
              }
            : {}),
        };
      },
    } as Record<string, any>,
    uniques: [{ properties: [propertyName, "id"] }],
    ...(policies ? { policies } : {}),
    ...(triggers ? { triggers } : {}),
  });

  // When `nullable: true` has no session-backed SQL default (`policy: false`), initialize
  // the relation to `null` on new instances so omitted `em.create()` fields match `Ref<T> | null`.
  let generatedClass: EntityCtor<object> = schema.class;
  if (nullable === true && variable === undefined) {
    abstract class NullableTenantMixin extends (base as EntityCtor<BaseEntity>) {
      [propertyName]: unknown = null;
    }
    Object.defineProperty(NullableTenantMixin, "name", { value: className });
    generatedClass = NullableTenantMixin;
  }

  if (variable !== undefined) {
    tenantDefaults.set(generatedClass, (meta, resolve) => {
      const type = resolve(entity());
      if (type) {
        meta.properties[propertyName].defaultRaw = defaultRaw(variable, type);
      }
    });
  }
  Reflect.defineMetadata(RESOURCE_OWNER_TYPE, entity, generatedClass);
  schema.setClass(generatedClass as typeof schema.class);
  ObjectType({ isAbstract: true })(generatedClass);

  for (const decorator of decorators ?? []) {
    decorator(generatedClass.prototype as object, propertyName);
  }

  return generatedClass as EntityCtor<
    InstanceType<TBase> &
      Record<TProperty, TenantPropertyValue<TTenant, TPolicy, TNullable>>
  >;
}
