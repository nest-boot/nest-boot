import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { ObjectType } from '@nest-boot/graphql';

import type { WithAudit } from '../interfaces/with-audit.interface.js';

const MEMBER_ID_DEFAULT =
  "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid";
const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds business-level audit fields (`createdBy`, `lastModifiedAt`, and
 * `lastModifiedBy`) on top of `base` without altering `BaseEntity.updatedAt`.
 * @param base - The `BaseEntity` subclass to extend.
 * @returns An abstract entity class extending `base` with business audit fields.
 */
export function mixinAudit<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithAudit> {
  if (
    typeof base !== 'function' ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      'mixinAudit requires a base class extending BaseEntity',
    );
  }

  const cached = mixinCache.get(base);
  if (cached) {
    return cached as EntityCtor<InstanceType<TBase> & WithAudit>;
  }

  const schema = defineEntity({
    name: `${base.name}WithAudit`,
    abstract: true,
    extends: base,
    properties: {
      createdBy: () =>
        p
          .manyToOne(WorkspaceMember)
          .ref()
          .nullable()
          .deleteRule('set null')
          .defaultRaw(MEMBER_ID_DEFAULT),
      lastModifiedAt: p.datetime().nullable(),
      lastModifiedBy: () =>
        p.manyToOne(WorkspaceMember).ref().nullable().deleteRule('set null'),
    },
    triggers: [
      {
        name: 'set_last_modified_by',
        timing: 'before',
        events: ['insert', 'update'],
        body: (columns) => {
          const lastModifiedAt = columns.lastModifiedAt.replaceAll('"', '""');
          const lastModifiedBy = columns.lastModifiedBy.replaceAll('"', '""');
          return `if new."${lastModifiedAt}" is not null and (tg_op = 'INSERT' or new."${lastModifiedAt}" is distinct from old."${lastModifiedAt}") and (tg_op = 'INSERT' and new."${lastModifiedBy}" is null or tg_op = 'UPDATE' and new."${lastModifiedBy}" is not distinct from old."${lastModifiedBy}") then new."${lastModifiedBy}" := coalesce(${MEMBER_ID_EXPR}, new."${lastModifiedBy}"); end if; return new;`;
        },
      },
    ],
  });

  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  const created = schema.class as EntityCtor<InstanceType<TBase> & WithAudit>;
  mixinCache.set(base, created);
  return created;
}
