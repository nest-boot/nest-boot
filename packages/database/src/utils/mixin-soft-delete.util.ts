import {
  defineEntity,
  type EntityCtor,
  p,
  type PolicyCallback,
  type PolicyDef,
} from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import { BaseEntity } from "../entities/base.entity.js";
import type { MixinSoftDeleteOptions } from "../interfaces/mixin-soft-delete-options.interface.js";
import type { WithSoftDelete } from "../interfaces/with-soft-delete.interface.js";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();
let mixinSequence = 0;

/**
 * Builds restrictive native PostgreSQL RLS policies for `deletedAt`.
 * @returns Restrictive policies hiding soft-deleted rows and blocking direct deletion.
 */
function buildSoftDeletePolicies(): PolicyDef[] {
  const isNotDeleted: PolicyCallback<Record<string, unknown>> = (columns) => {
    const column = String(columns.deletedAt).replaceAll('"', '""');
    return `"${column}" is null`;
  };

  return [
    {
      type: "restrictive",
      command: "all",
      using: isNotDeleted,
      check: isNotDeleted,
    },
    {
      type: "restrictive",
      command: "delete",
      using: () => "false",
    },
  ];
}

/**
 * Builds an abstract soft-delete entity class and applies optional decorators.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional decorators and RLS policy toggle.
 * @param suffix - Unique suffix appended when custom options are provided.
 * @returns The generated abstract entity constructor.
 */
function createSoftDeleteMixin<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
  options: MixinSoftDeleteOptions | undefined,
  suffix: string,
): EntityCtor<InstanceType<TBase> & WithSoftDelete> {
  const enablePolicies = options?.policies ?? true;
  const schema = defineEntity({
    name: `${base.name}WithSoftDelete${suffix}`,
    abstract: true,
    extends: base,
    properties: {
      deletedAt: p.datetime().nullable().index(),
    },
    ...(enablePolicies ? { policies: buildSoftDeletePolicies() } : {}),
  });

  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  for (const decorator of options?.decorators ?? []) {
    decorator(schema.class.prototype as object, "deletedAt");
  }

  return schema.class as EntityCtor<InstanceType<TBase> & WithSoftDelete>;
}

/**
 * Adds a nullable `deletedAt` timestamp and optional soft-delete RLS policies
 * on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional decorators and RLS policy toggle.
 * @returns An abstract entity class extending `base` with soft-delete fields.
 */
export function mixinSoftDelete<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
  options?: MixinSoftDeleteOptions,
): EntityCtor<InstanceType<TBase> & WithSoftDelete> {
  if (
    typeof base !== "function" ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      "mixinSoftDelete requires a base class extending BaseEntity",
    );
  }

  const hasCustomOptions =
    options !== undefined &&
    (options.policies !== undefined || (options.decorators?.length ?? 0) > 0);

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithSoftDelete>;
    }

    const created = createSoftDeleteMixin(base, undefined, "");
    mixinCache.set(base, created);
    return created;
  }

  return createSoftDeleteMixin(base, options, `_${String(++mixinSequence)}`);
}
