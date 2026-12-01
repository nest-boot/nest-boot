import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';

import type { WithAudit } from '../interfaces/with-audit.interface.js';

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithAudit> | undefined;

/**
 * Adds nullable `createdBy`, `updatedBy`, and `deletedBy` workspace-member
 * audit references to an entity class.
 * @returns An abstract entity class with audit actor references.
 */
export function mixinAudit(): EntityCtor<WithAudit>;
/**
 * Adds nullable `createdBy`, `updatedBy`, and `deletedBy` workspace-member
 * audit references on top of an existing base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class extending `base` with audit actor references.
 */
export function mixinAudit<TBase extends EntityCtor<object>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithAudit>;
/**
 * Adds nullable `createdBy`, `updatedBy`, and `deletedBy` workspace-member
 * audit references to an entity class.
 * @param base - Optional base entity class.
 * @returns An abstract entity class with audit actor references.
 */
export function mixinAudit<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(base?: TBase): EntityCtor<InstanceType<TBase> & WithAudit> {
  if (!base && defaultStandaloneMixin) {
    return defaultStandaloneMixin as EntityCtor<
      InstanceType<TBase> & WithAudit
    >;
  }
  if (base) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithAudit>;
    }
  }

  const actorRelation = () =>
    p.manyToOne(WorkspaceMember).ref().nullable().deleteRule('set null');
  const schema = defineEntity({
    name: base ? `${base.name}WithAudit` : 'WithAudit',
    abstract: true,
    extends: base,
    properties: {
      createdBy: actorRelation,
      updatedBy: actorRelation,
      deletedBy: actorRelation,
    },
  });

  schema.setClass(schema.class);
  const created = schema.class as EntityCtor<InstanceType<TBase> & WithAudit>;

  if (base) {
    mixinCache.set(base, created);
  } else {
    defaultStandaloneMixin = created;
  }

  return created;
}
