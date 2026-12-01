import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { ObjectType } from '@nest-boot/graphql';

import type { WithTrash } from '../interfaces/with-trash.interface.js';

const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds recycle-bin fields (`trashedAt` and `trashedBy`) with a trigger that
 * auto-populates or clears `trashedBy` from `app.auth.workspace_member.id`.
 * @param base - The `BaseEntity` subclass to extend.
 * @returns An abstract entity class extending `base` with recycle-bin fields.
 */
export function mixinTrash<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithTrash> {
  if (
    typeof base !== 'function' ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      'mixinTrash requires a base class extending BaseEntity',
    );
  }

  const cached = mixinCache.get(base);
  if (cached) {
    return cached as EntityCtor<InstanceType<TBase> & WithTrash>;
  }

  const schema = defineEntity({
    name: `${base.name}WithTrash`,
    abstract: true,
    extends: base,
    properties: {
      trashedAt: p.datetime().nullable().index(),
      trashedBy: () =>
        p.manyToOne(WorkspaceMember).ref().nullable().deleteRule('set null'),
    },
    triggers: [
      {
        name: 'set_trashed_by',
        timing: 'before',
        events: ['insert', 'update'],
        body: (columns) => {
          const trashedAt = columns.trashedAt.replaceAll('"', '""');
          const trashedBy = columns.trashedBy.replaceAll('"', '""');
          return `if new."${trashedAt}" is null then new."${trashedBy}" := null; elsif (tg_op = 'INSERT' or old."${trashedAt}" is null) and new."${trashedBy}" is null then new."${trashedBy}" := ${MEMBER_ID_EXPR}; end if; return new;`;
        },
      },
    ],
  });

  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  const created = schema.class as EntityCtor<InstanceType<TBase> & WithTrash>;
  mixinCache.set(base, created);
  return created;
}
