import type { EntityCtor, Ref } from "@mikro-orm/core";
import {
  type BaseEntity,
  mixinTenant,
  type TenantPolicyOptions,
} from "@nest-boot/database";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { MixinWorkspaceMemberOptions } from "../interfaces/mixin-workspace-member-options.interface.js";
import type { WithWorkspaceMember } from "../interfaces/with-workspace-member.interface.js";

type WorkspaceMemberMixinFields<TPolicy> = false extends TPolicy
  ? { workspaceMember: Ref<WorkspaceMember> }
  : WithWorkspaceMember;

const DEFAULT_WORKSPACE_MEMBER_VARIABLE = "app.auth.workspace_member.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds a required `workspaceMember: Opt<Ref<WorkspaceMember>>` relation,
 * composite unique `(workspaceMember, id)` constraint, and native PostgreSQL
 * RLS policy scoped to `app.auth.workspace_member.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class extending `base` with workspace-member scoping.
 */
export function mixinWorkspaceMember<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceMemberOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>> {
  const hasCustomOptions =
    options !== undefined && Object.keys(options).length > 0;

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>
      >;
    }
    const created = mixinTenant(base, {
      property: { entity: () => WorkspaceMember, name: "workspaceMember" },
      policy: { variable: DEFAULT_WORKSPACE_MEMBER_VARIABLE },
    });
    mixinCache.set(base, created);
    return created;
  }

  return mixinTenant(base, {
    property: {
      ...options?.property,
      entity: () => WorkspaceMember,
      name: "workspaceMember",
    },
    ...(options?.decorators !== undefined
      ? { decorators: options.decorators }
      : {}),
    policy:
      options?.policy === false
        ? false
        : {
            ...options?.policy,
            variable:
              options?.policy?.variable ?? DEFAULT_WORKSPACE_MEMBER_VARIABLE,
          },
  });
}
