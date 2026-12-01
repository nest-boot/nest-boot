import { defineEntity, type EntityCtor, p } from '@mikro-orm/core';
import { WorkspaceMember } from '@nest-boot/auth';
import { Field } from '@nest-boot/graphql';

import type { WithAudit } from '../interfaces/with-audit.interface.js';

const MEMBER_ID_DEFAULT =
  "(NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid";
const MEMBER_ID_EXPR =
  "nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithAudit> | undefined;

/**
 * Adds business-level audit fields (`createdBy`, `lastModifiedAt`, and
 * `lastModifiedBy`) without altering `BaseEntity.updatedAt`.
 * @returns An abstract entity class with business audit fields.
 */
export function mixinAudit(): EntityCtor<WithAudit>;
/**
 * Adds business-level audit fields (`createdBy`, `lastModifiedAt`, and
 * `lastModifiedBy`) on top of an existing base entity class.
 * @param base - The class to extend when composing entity capabilities.
 * @returns An abstract entity class extending `base` with business audit fields.
 */
export function mixinAudit<TBase extends EntityCtor<object>>(
  base: TBase,
): EntityCtor<InstanceType<TBase> & WithAudit>;
/**
 * Adds business-level audit fields (`createdBy`, `lastModifiedAt`, and
 * `lastModifiedBy`) to an entity class.
 * @param base - Optional base entity class.
 * @returns An abstract entity class with business audit fields.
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

  const schema = defineEntity({
    name: base ? `${base.name}WithAudit` : 'WithAudit',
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
          return `if new."${lastModifiedAt}" is not null and (tg_op = 'INSERT' or new."${lastModifiedAt}" is distinct from old."${lastModifiedAt}") and (tg_op = 'INSERT' and new."${lastModifiedBy}" is null or tg_op = 'UPDATE' and new."${lastModifiedBy}" is not distinct from old."${lastModifiedBy}") then new."${lastModifiedBy}" := ${MEMBER_ID_EXPR}; end if; return new;`;
        },
      },
    ],
  });

  schema.setClass(schema.class);
  Field(() => Date, { nullable: true })(
    schema.class.prototype as object,
    'lastModifiedAt',
  );

  const created = schema.class as EntityCtor<InstanceType<TBase> & WithAudit>;

  if (base) {
    mixinCache.set(base, created);
  } else {
    defaultStandaloneMixin = created;
  }

  return created;
}
