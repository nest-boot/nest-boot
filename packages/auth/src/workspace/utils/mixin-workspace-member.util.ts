import type { EntityCtor, Ref } from "@mikro-orm/core";
import {
  type BaseEntity,
  mixinTenant,
  type MixinTenantPropertyOptions,
} from "@nest-boot/database";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { MixinWorkspaceMemberOptions } from "../interfaces/mixin-workspace-member-options.interface.js";
import type { WithWorkspaceMember } from "../interfaces/with-workspace-member.interface.js";

type WorkspaceMemberMixinFields<TPolicy, TNullable> = true extends TNullable
  ? WithWorkspaceMember<true>
  : false extends TPolicy
    ? { workspaceMember: Ref<WorkspaceMember> }
    : WithWorkspaceMember;

const DEFAULT_WORKSPACE_MEMBER_VARIABLE = "app.auth.workspace_member.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds a `workspaceMember` relation (`Opt<Ref<WorkspaceMember>>` by default, or
 * `Ref<WorkspaceMember> | null` when `property.nullable` is `true`), composite unique
 * `(workspaceMember, id)` constraint, and native PostgreSQL RLS policy scoped to
 * `app.auth.workspace_member.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy toggle.
 * @returns An abstract entity class extending `base` with workspace-member scoping.
 */
export function mixinWorkspaceMember<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends boolean | undefined = undefined,
  TNullable extends boolean | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceMemberOptions<TNullable> & { policy?: TPolicy } & ([
      TNullable,
    ] extends [never]
      ? unknown
      : [TNullable] extends [true]
        ? { property: { nullable: true } }
        : unknown),
): EntityCtor<
  InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy, TNullable>
> {
  const hasCustomOptions =
    options !== undefined &&
    (options.property !== undefined ||
      (options.decorators?.length ?? 0) > 0 ||
      options.policy === false);

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy, TNullable>
      >;
    }
  }

  const created = mixinTenant(base, {
    property: {
      ...(options?.property as Omit<
        MixinTenantPropertyOptions<WorkspaceMember, "workspaceMember">,
        "entity" | "name"
      >),
      entity: () => WorkspaceMember,
      name: "workspaceMember",
    },
    decorators: options?.decorators,
    policy:
      options?.policy === false
        ? false
        : { variable: DEFAULT_WORKSPACE_MEMBER_VARIABLE },
  });

  if (!hasCustomOptions) {
    mixinCache.set(base, created);
  }
  return created;
}
