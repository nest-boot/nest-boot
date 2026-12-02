import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';
import { ObjectType } from '@nest-boot/graphql';

import type { WithArchive } from '../interfaces/with-archive.interface.js';

const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds archive fields (`archivedAt` and `archivedBy`) with a trigger that
 * auto-populates or clears `archivedBy` from `app.auth.workspace_member.id`.
 * @param base - The `BaseEntity` subclass to extend.
 * @returns An abstract entity class extending `base` with archive fields.
 */
export function mixinArchive<TBase extends EntityCtor<BaseEntity>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithArchive> {
  if (
    typeof base !== 'function' ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      'mixinArchive requires a base class extending BaseEntity',
    );
  }

  const cached = mixinCache.get(base);
  if (cached) {
    return cached as EntityCtor<InstanceType<TBase> & WithArchive>;
  }

  const schema = defineEntity({
    name: `${base.name}WithArchive`,
    abstract: true,
    extends: base,
    properties: {
      archivedAt: p.datetime().nullable(),
      archivedBy: () =>
        p.manyToOne(WorkspaceMember).ref().nullable().deleteRule('set null'),
    },
    triggers: [
      {
        name: 'set_archived_by',
        timing: 'before',
        events: ['insert', 'update'],
        body: (columns) => {
          const archivedAt = columns.archivedAt.replaceAll('"', '""');
          const archivedBy = columns.archivedBy.replaceAll('"', '""');
          return `if new."${archivedAt}" is null then new."${archivedBy}" := null; elsif (tg_op = 'INSERT' or old."${archivedAt}" is null) and new."${archivedBy}" is null then new."${archivedBy}" := ${MEMBER_ID_EXPR}; end if; return new;`;
        },
      },
    ],
  });

  schema.setClass(schema.class);
  ObjectType({ isAbstract: true })(schema.class);

  const created = schema.class as EntityCtor<InstanceType<TBase> & WithArchive>;
  mixinCache.set(base, created);
  return created;
}
