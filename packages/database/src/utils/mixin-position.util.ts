import { defineEntity, type EntityCtor, p } from "@mikro-orm/core";
import { ObjectType } from "@nest-boot/graphql";

import type { MixinPositionOptions } from "../interfaces/mixin-position-options.interface.js";
import type { WithPosition } from "../interfaces/with-position.interface.js";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithPosition> | undefined;
let mixinSequence = 0;

/**
 * Builds an abstract positioned entity class and applies optional decorators.
 * @param base - Optional entity superclass.
 * @param options - Optional property decorators applied to `position`.
 * @param suffix - Unique suffix appended when custom options are provided.
 * @returns The generated abstract entity constructor.
 */
function createPositionMixin<TBase extends EntityCtor<object>>(
  base: TBase | undefined,
  options: MixinPositionOptions | undefined,
  suffix: string,
): EntityCtor<InstanceType<TBase> & WithPosition> {
  const baseName = base ? `${base.name}WithPosition` : "WithPosition";
  const schema = defineEntity({
    name: `${baseName}${suffix}`,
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

  // MikroORM generates a constructor that extends the supplied base class.
  return schema.class as EntityCtor<InstanceType<TBase> & WithPosition>;
}

/**
 * Adds a fractional position to an entity class.
 * @param options - Optional property decorators applied to `position`.
 * @returns An abstract entity class with the fractional position fields.
 */
export function mixinPosition(
  options?: MixinPositionOptions,
): EntityCtor<WithPosition>;
/**
 * Adds a fractional position on top of an existing base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @param options - Optional property decorators applied to `position`.
 * @returns An abstract entity class extending `base` with the fractional position fields.
 */
export function mixinPosition<TBase extends EntityCtor<object>>(
  base: TBase,
  options?: MixinPositionOptions,
): EntityCtor<InstanceType<TBase> & WithPosition>;
/**
 * Adds a fractional position to an entity class.
 * @param baseOrOptions - Optional base entity class or mixin options.
 * @param maybeOptions - Optional property decorators when `base` is provided.
 * @returns An abstract entity class with the fractional position fields.
 */
export function mixinPosition<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(
  baseOrOptions?: TBase | MixinPositionOptions,
  maybeOptions?: MixinPositionOptions,
): EntityCtor<InstanceType<TBase> & WithPosition> {
  const hasBase = typeof baseOrOptions === "function";
  const base = hasBase ? baseOrOptions : undefined;
  const options = hasBase ? maybeOptions : baseOrOptions;
  const hasDecorators = (options?.decorators?.length ?? 0) > 0;

  if (!hasDecorators) {
    if (!base) {
      defaultStandaloneMixin ??= createPositionMixin(undefined, undefined, "");
      return defaultStandaloneMixin as EntityCtor<
        InstanceType<TBase> & WithPosition
      >;
    }

    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithPosition>;
    }

    const created = createPositionMixin(base, undefined, "");
    mixinCache.set(base, created);
    return created;
  }

  return createPositionMixin(base, options, `_${String(++mixinSequence)}`);
}
