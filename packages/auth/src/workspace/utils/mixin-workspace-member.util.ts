import type { EntityCtor, Ref } from "@mikro-orm/core";
import { mixinTenant, type TenantPolicyOptions } from "@nest-boot/database";

import { WorkspaceMember } from "../entities/workspace-member.entity.js";
import type { MixinWorkspaceMemberOptions } from "../interfaces/mixin-workspace-member-options.interface.js";
import type { WithWorkspaceMember } from "../interfaces/with-workspace-member.interface.js";

type WorkspaceMemberMixinFields<TPolicy> = [TPolicy] extends [false]
  ? { workspaceMember: Ref<WorkspaceMember> }
  : WithWorkspaceMember;

const DEFAULT_WORKSPACE_MEMBER_VARIABLE = "app.auth.workspace_member.id";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithWorkspaceMember> | undefined;

/**
 * Builds the `mixinTenant` options preconfigured for workspace-member scoping.
 * @param options - Optional workspace-member mixin overrides.
 * @returns Options forwarded to `mixinTenant`.
 */
function buildTenantOptions(options?: MixinWorkspaceMemberOptions) {
  return {
    property: {
      ...options?.property,
      entity: () => WorkspaceMember,
      name: "workspaceMember" as const,
    },
    ...(options?.decorators !== undefined
      ? { decorators: options.decorators }
      : {}),
    policy:
      options?.policy === false
        ? (false as const)
        : {
            variable: DEFAULT_WORKSPACE_MEMBER_VARIABLE,
            ...options?.policy,
          },
  };
}

/**
 * Adds a required `workspaceMember: Opt<Ref<WorkspaceMember>>` relation and
 * native PostgreSQL RLS policy scoped to `app.auth.workspace_member.id` without a base class.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class with workspace-member scoping.
 */
export function mixinWorkspaceMember<
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  options?: MixinWorkspaceMemberOptions & { policy?: TPolicy },
): EntityCtor<WorkspaceMemberMixinFields<TPolicy>>;
/**
 * Adds a required `workspaceMember: Opt<Ref<WorkspaceMember>>` relation and
 * native PostgreSQL RLS policy scoped to `app.auth.workspace_member.id` on top of `base`.
 * @param base - The class to extend when composing entity capabilities.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class extending `base` with workspace-member scoping.
 */
export function mixinWorkspaceMember<
  TBase extends EntityCtor<object>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceMemberOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>>;
/**
 * Adds a required `workspaceMember: Opt<Ref<WorkspaceMember>>` relation and
 * native PostgreSQL RLS policy scoped to `app.auth.workspace_member.id`.
 * @param baseOrOptions - Optional base entity class or workspace-member mixin options.
 * @param maybeOptions - Optional workspace-member mixin options when `base` is provided.
 * @returns An abstract entity class with workspace-member scoping.
 */
export function mixinWorkspaceMember<
  TBase extends EntityCtor<object> = EntityCtor<object>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  baseOrOptions?: TBase | (MixinWorkspaceMemberOptions & { policy?: TPolicy }),
  maybeOptions?: MixinWorkspaceMemberOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>> {
  const hasBase = typeof baseOrOptions === "function";
  const base = hasBase ? baseOrOptions : undefined;
  const options = hasBase ? maybeOptions : baseOrOptions;
  const hasCustomOptions =
    options !== undefined && Object.keys(options).length > 0;

  if (!hasCustomOptions) {
    if (!base) {
      defaultStandaloneMixin ??= mixinTenant(buildTenantOptions());
      return defaultStandaloneMixin as EntityCtor<
        InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>
      >;
    }

    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>
      >;
    }

    const created = mixinTenant(base, buildTenantOptions());
    mixinCache.set(base, created);
    return created;
  }

  return (
    base
      ? mixinTenant(base, buildTenantOptions(options))
      : mixinTenant(buildTenantOptions(options))
  ) as EntityCtor<InstanceType<TBase> & WorkspaceMemberMixinFields<TPolicy>>;
}
