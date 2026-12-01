import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { Field } from '@nest-boot/graphql';

import type { WithTrash } from '../interfaces/with-trash.interface.js';

const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithTrash> | undefined;

/**
 * Adds recycle-bin fields (`trashedAt` and `trashedBy`) with a trigger that
 * auto-populates or clears `trashedBy` from `app.auth.workspace_member.id`.
 * @returns An abstract entity class with recycle-bin fields.
 */
export function mixinTrash(): EntityCtor<WithTrash>;
/**
 * Adds recycle-bin fields (`trashedAt` and `trashedBy`) on top of an existing
 * base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class extending `base` with recycle-bin fields.
 */
export function mixinTrash<TBase extends EntityCtor<object>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithTrash>;
/**
 * Adds recycle-bin fields (`trashedAt` and `trashedBy`) to an entity class.
 * @param base - Optional base entity class.
 * @returns An abstract entity class with recycle-bin fields.
 */
export function mixinTrash<
  TBase extends EntityCtor<object> = EntityCtor<object>,
>(base?: TBase): EntityCtor<InstanceType<TBase> & WithTrash> {
  if (!base && defaultStandaloneMixin) {
    return defaultStandaloneMixin as EntityCtor<
      InstanceType<TBase> & WithTrash
    >;
  }
  if (base) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<InstanceType<TBase> & WithTrash>;
    }
  }

  const schema = defineEntity({
    name: base ? `${base.name}WithTrash` : 'WithTrash',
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
  Field(() => Date, { nullable: true })(
    schema.class.prototype as object,
    'trashedAt',
  );

  const created = schema.class as EntityCtor<InstanceType<TBase> & WithTrash>;

  if (base) {
    mixinCache.set(base, created);
  } else {
    defaultStandaloneMixin = created;
  }

  return created;
}
