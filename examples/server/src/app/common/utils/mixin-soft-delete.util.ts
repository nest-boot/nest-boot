import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { mixinSoftDelete as baseMixinSoftDelete } from '@nest-boot/database';
import { Field } from '@nest-boot/graphql';

import type { WithSoftDelete } from '../interfaces/with-soft-delete.interface.js';

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithSoftDelete> | undefined;

/**
 * Adds application-level recycle-bin soft-delete fields (`deletedAt` and
 * `deletedBy`) on top of `@nest-boot/database`'s `mixinSoftDelete`.
 * @returns An abstract entity class with soft-delete fields.
 */
export function mixinSoftDelete(): EntityCtor<WithSoftDelete>;
/**
 * Adds application-level recycle-bin soft-delete fields (`deletedAt` and
 * `deletedBy`) on top of an existing base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class extending `base` with soft-delete fields.
 */
export function mixinSoftDelete<TBase extends EntityCtor<object>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithSoftDelete>;
/**
 * Adds application-level recycle-bin soft-delete fields (`deletedAt` and
 * `deletedBy`) to an entity class.
 * @param base - Optional base entity class.
 * @returns An abstract entity class with soft-delete fields.
 */
export function mixinSoftDelete<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(base?: TBase): EntityCtor<InstanceType<TBase> & WithSoftDelete> {
  if (!base && defaultStandaloneMixin) {
    return defaultStandaloneMixin as EntityCtor<
      InstanceType<TBase> & WithSoftDelete
    >;
  }
  if (base) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithSoftDelete>;
    }
  }

  const softDeleteBase = base
    ? baseMixinSoftDelete(base, {
        policies: false,
        decorators: [Field(() => Date, { nullable: true })],
      })
    : baseMixinSoftDelete({
        policies: false,
        decorators: [Field(() => Date, { nullable: true })],
      });

  const schema = defineEntity({
    name: base ? `${base.name}WithAppSoftDelete` : 'WithAppSoftDelete',
    abstract: true,
    extends: softDeleteBase,
    properties: {
      deletedBy: () =>
        p.manyToOne(WorkspaceMember).ref().nullable().deleteRule('set null'),
    },
  });

  schema.setClass(schema.class);
  const created = schema.class as EntityCtor<
    InstanceType<TBase> & WithSoftDelete
  >;

  if (base) {
    mixinCache.set(base, created);
  } else {
    defaultStandaloneMixin = created;
  }

  return created;
}
