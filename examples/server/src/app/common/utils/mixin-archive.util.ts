import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { Field } from '@nest-boot/graphql';

import type { WithArchive } from '../interfaces/with-archive.interface.js';

const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithArchive> | undefined;

/**
 * Adds archive fields (`archivedAt` and `archivedBy`) with a trigger that
 * auto-populates or clears `archivedBy` from `app.auth.workspace_member.id`.
 * @returns An abstract entity class with archive fields.
 */
export function mixinArchive(): EntityCtor<WithArchive>;
/**
 * Adds archive fields (`archivedAt` and `archivedBy`) on top of an existing
 * base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class extending `base` with archive fields.
 */
export function mixinArchive<TBase extends EntityCtor<object>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithArchive>;
/**
 * Adds archive fields (`archivedAt` and `archivedBy`) to an entity class.
 * @param base - Optional base entity class.
 * @returns An abstract entity class with archive fields.
 */
export function mixinArchive<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(base?: TBase): EntityCtor<InstanceType<TBase> & WithArchive> {
  if (!base && defaultStandaloneMixin) {
    return defaultStandaloneMixin as EntityCtor<
      InstanceType<TBase> & WithArchive
    >;
  }
  if (base) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithArchive>;
    }
  }

  const schema = defineEntity({
    name: base ? `${base.name}WithArchive` : 'WithArchive',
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
  Field(() => Date, { nullable: true })(
    schema.class.prototype as object,
    'archivedAt',
  );

  const created = schema.class as EntityCtor<InstanceType<TBase> & WithArchive>;

  if (base) {
    mixinCache.set(base, created);
  } else {
    defaultStandaloneMixin = created;
  }

  return created;
}
