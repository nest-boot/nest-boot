import type { EntityCtor, Ref } from "@mikro-orm/core";
import { type BaseEntity, mixinTenant } from "@nest-boot/database";

import { Workspace } from "../entities/workspace.entity.js";
import type { MixinWorkspaceOptions } from "../interfaces/mixin-workspace-options.interface.js";
import type { WithWorkspace } from "../interfaces/with-workspace.interface.js";

type WorkspaceMixinFields<TPolicy> = false extends TPolicy
  ? { workspace: Ref<Workspace> }
  : WithWorkspace;

const DEFAULT_WORKSPACE_VARIABLE = "app.auth.workspace.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds a required `workspace: Opt<Ref<Workspace>>` relation, composite unique
 * `(workspace, id)` constraint, and native PostgreSQL RLS policy scoped to
 * `app.auth.workspace.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy toggle.
 * @returns An abstract entity class extending `base` with workspace scoping.
 */
export function mixinWorkspace<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends boolean | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & WorkspaceMixinFields<TPolicy>> {
  const hasCustomOptions =
    options !== undefined &&
    (options.property !== undefined ||
      (options.decorators?.length ?? 0) > 0 ||
      options.policy === false);

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & WorkspaceMixinFields<TPolicy>
      >;
    }
    const created = mixinTenant(base, {
      property: { entity: () => Workspace, name: "workspace" },
      policy: { variable: DEFAULT_WORKSPACE_VARIABLE },
    });
    mixinCache.set(base, created);
    return created;
  }

  return mixinTenant(base, {
    property: {
      ...options?.property,
      entity: () => Workspace,
      name: "workspace",
    },
    ...(options?.decorators !== undefined
      ? { decorators: options.decorators }
      : {}),
    policy:
      options?.policy === false
        ? false
        : { variable: DEFAULT_WORKSPACE_VARIABLE },
  });
}
