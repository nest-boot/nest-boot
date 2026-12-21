import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import { BaseEntity } from "../entities/base.entity.js";
import type { HasPosition } from "../interfaces/has-position.interface.js";
import type { MixinPositionOptions } from "../interfaces/mixin-position-options.interface.js";
import { assertAbstractBaseEntity } from "./assert-abstract-base-entity.util.js";

// The generated class inherits static members (e.g. file scope metadata).
type Positioned<TBase extends EntityCtor<BaseEntity>> = EntityCtor<
  InstanceType<TBase> & HasPosition
> &
  Omit<TBase, "prototype">;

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
): Positioned<TBase> {
  assertAbstractBaseEntity(base, "mixinPosition");

  const hasDecorators = (options?.decorators?.length ?? 0) > 0;
  if (!hasDecorators) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as Positioned<TBase>;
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

  const created = schema.class as Positioned<TBase>;
  if (!hasDecorators) {
    mixinCache.set(base, created);
  }
  return created;
}
