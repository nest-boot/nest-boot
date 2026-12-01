import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';

import type { WithAudit } from '../interfaces/with-audit.interface.js';

const MEMBER_ID_DEFAULT =
  "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid";
const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithAudit> | undefined;

/**
 * Adds nullable `createdBy` and `updatedBy` workspace-member audit references
 * auto-populated from `app.auth.workspace_member.id` via defaults and trigger.
 * @returns An abstract entity class with audit actor references.
 */
export function mixinAudit(): EntityCtor<WithAudit>;
/**
 * Adds nullable `createdBy` and `updatedBy` workspace-member audit references
 * on top of an existing base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class extending `base` with audit actor references.
 */
export function mixinAudit<TBase extends EntityCtor<object>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithAudit>;
/**
 * Adds nullable `createdBy` and `updatedBy` workspace-member audit references
 * to an entity class.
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
    p
      .manyToOne(WorkspaceMember)
      .ref()
      .nullable()
      .deleteRule('set null')
      .defaultRaw(MEMBER_ID_DEFAULT);
  const schema = defineEntity({
    name: base ? `${base.name}WithAudit` : 'WithAudit',
    abstract: true,
    extends: base,
    properties: {
      createdBy: actorRelation,
      updatedBy: actorRelation,
    },
    triggers: [
      {
        name: 'set_updated_by',
        timing: 'before',
        events: ['update'],
        body: (columns) => {
          const updatedBy = columns.updatedBy.replaceAll('"', '""');
          return `if new."${updatedBy}" is not distinct from old."${updatedBy}" then new."${updatedBy}" := ${MEMBER_ID_EXPR}; end if; return new;`;
        },
      },
    ],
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
