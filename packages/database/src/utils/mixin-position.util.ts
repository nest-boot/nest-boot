import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import { BaseEntity } from "../entities/base.entity.js";
import type { MixinPositionOptions } from "../interfaces/mixin-position-options.interface.js";
import type { WithPosition } from "../interfaces/with-position.interface.js";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();
let mixinSequence = 0;

/**
 * Adds a fractional position on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property decorators applied to `position`.
 * @returns An abstract entity class extending `base` with the fractional position fields.
 */
export function mixinPosition<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
  options?: MixinPositionOptions,
): EntityCtor<InstanceType<TBase> & WithPosition> {
  if (
    typeof base !== "function" ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      "mixinPosition requires a base class extending BaseEntity",
    );
  }

  const hasDecorators = (options?.decorators?.length ?? 0) > 0;
  if (!hasDecorators) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithPosition>;
    }
  }

  const suffix = hasDecorators ? `_${String(++mixinSequence)}` : "";
  const schema = defineEntity({
    name: `${base.name}WithPosition${suffix}`,
    abstract: true,
    extends: base,
    properties: {
      position: p
        .text()
        .collation("C")
        .check((columns) => `${columns.position} ~ '^[!-~]*["-~]$'`),
    },
  });

  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  for (const decorator of options?.decorators ?? []) {
    decorator(schema.class.prototype as object, "position");
  }

  const created = schema.class as EntityCtor<
    InstanceType<TBase> & WithPosition
  >;
  if (!hasDecorators) {
    mixinCache.set(base, created);
  }
  return created;
}
