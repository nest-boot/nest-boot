import type { EntityCtor, Ref } from "@mikro-orm/core";
import {
  type BaseEntity,
  mixinTenant,
  type TenantPolicyOptions,
} from "@nest-boot/database";

import { Workspace } from "../entities/workspace.entity.js";
import type { MixinWorkspaceOptions } from "../interfaces/mixin-workspace-options.interface.js";
import type { WithWorkspace } from "../interfaces/with-workspace.interface.js";

type WorkspaceMixinFields<TPolicy> = [TPolicy] extends [false]
  ? { workspace: Ref<Workspace> }
  : WithWorkspace;

const DEFAULT_WORKSPACE_VARIABLE = "app.auth.workspace.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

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
 * Adds a required `workspace: Opt<Ref<Workspace>>` relation, composite unique
 * `(workspace, id)` constraint, and native PostgreSQL RLS policy scoped to
 * `app.auth.workspace.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class extending `base` with workspace scoping.
 */
export function mixinWorkspace<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMixinFields<TPolicy>> {
  const hasCustomOptions =
    options !== undefined && Object.keys(options).length > 0;

  if (!hasCustomOptions) {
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

  return mixinTenant(base, buildTenantOptions(options));
}
