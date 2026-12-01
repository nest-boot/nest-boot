import type { EntityCtor, Ref } from "@mikro-orm/core";
import { mixinTenant, type TenantPolicyOptions } from "@nest-boot/database";

import { Workspace } from "../entities/workspace.entity.js";
import type { MixinWorkspaceOptions } from "../interfaces/mixin-workspace-options.interface.js";
import type { WithWorkspace } from "../interfaces/with-workspace.interface.js";

type WorkspaceMixinFields<TPolicy> = [TPolicy] extends [false]
  ? { workspace: Ref<Workspace> }
  : WithWorkspace;

const DEFAULT_WORKSPACE_VARIABLE = "app.auth.workspace.id";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithWorkspace> | undefined;

/**
 * Builds the `mixinTenant` options preconfigured for workspace scoping.
 * @param options - Optional workspace mixin overrides.
 * @returns Options forwarded to `mixinTenant`.
 */
function buildTenantOptions(options?: MixinWorkspaceOptions) {
  return {
    property: {
      ...options?.property,
      entity: () => Workspace,
      name: "workspace" as const,
    },
    ...(options?.decorators !== undefined
      ? { decorators: options.decorators }
      : {}),
    policy:
      options?.policy === false
        ? (false as const)
        : {
            variable: DEFAULT_WORKSPACE_VARIABLE,
            ...options?.policy,
          },
  };
}

/**
 * Adds a required `workspace: Ref<Workspace>` relation and native PostgreSQL
 * RLS policy scoped to `app.auth.workspace.id` without a base class.
 * @param options - Optional delete rule, decorators, and RLS policy overrides.
 * @returns An abstract entity class with workspace scoping.
 */
export function mixinWorkspace<
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  options?: MixinWorkspaceOptions & { policy?: TPolicy },
): EntityCtor<WorkspaceMixinFields<TPolicy>>;
/**
 * Adds a required `workspace: Ref<Workspace>` relation and native PostgreSQL
 * RLS policy scoped to `app.auth.workspace.id` on top of `base`.
 * @param base - The class to extend when composing entity capabilities.
 * @param options - Optional delete rule, decorators, and RLS policy overrides.
 * @returns An abstract entity class extending `base` with workspace scoping.
 */
export function mixinWorkspace<
  TBase extends EntityCtor<object>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMixinFields<TPolicy>>;
/**
 * Adds a required `workspace: Ref<Workspace>` relation and native PostgreSQL
 * RLS policy scoped to `app.auth.workspace.id`.
 * @param baseOrOptions - Optional base entity class or workspace mixin options.
 * @param maybeOptions - Optional workspace mixin options when `base` is provided.
 * @returns An abstract entity class with workspace scoping.
 */
export function mixinWorkspace<
  TBase extends EntityCtor<object> = EntityCtor<object>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  baseOrOptions?: TBase | (MixinWorkspaceOptions & { policy?: TPolicy }),
  maybeOptions?: MixinWorkspaceOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMixinFields<TPolicy>> {
  const hasBase = typeof baseOrOptions === "function";
  const base = hasBase ? baseOrOptions : undefined;
  const options = hasBase ? maybeOptions : baseOrOptions;
  const hasCustomOptions =
    options !== undefined && Object.keys(options).length > 0;

  if (!hasCustomOptions) {
    if (!base) {
      defaultStandaloneMixin ??= mixinTenant(buildTenantOptions());
      return defaultStandaloneMixin as EntityCtor<
        InstanceType<TBase> & WorkspaceMixinFields<TPolicy>
      >;
    }

    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & WorkspaceMixinFields<TPolicy>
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
  ) as EntityCtor<InstanceType<TBase> & WorkspaceMixinFields<TPolicy>>;
}
