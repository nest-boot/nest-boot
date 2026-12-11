import type { EntityCtor, Ref } from "@mikro-orm/core";
import {
  type BaseEntity,
  mixinTenant,
  type MixinTenantPropertyOptions,
} from "@nest-boot/database";

import { AuthResourceScope } from "../../common/decorators/auth-resource-scope.decorator.js";
import { Workspace } from "../entities/workspace.entity.js";
import type { HasWorkspace } from "../interfaces/has-workspace.interface.js";
import type { MixinWorkspaceOptions } from "../interfaces/mixin-workspace-options.interface.js";

type WorkspaceMixinFields<TPolicy, TNullable> = true extends TNullable
  ? HasWorkspace<true>
  : false extends TPolicy
    ? { workspace: Ref<Workspace> }
    : HasWorkspace;

const DEFAULT_WORKSPACE_VARIABLE = "app.auth.workspace.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds a `workspace` relation (`Opt<Ref<Workspace>>` by default, or `Ref<Workspace> | null`
 * when `property.nullable` is `true`), composite unique `(workspace, id)` constraint, and
 * native PostgreSQL RLS policy scoped to `app.auth.workspace.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy toggle.
 * @returns An abstract entity class extending `base` with workspace scoping.
 */
export function mixinWorkspace<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends boolean | undefined = undefined,
  TNullable extends boolean | undefined = undefined,
>(
  base: TBase,
  options?: MixinWorkspaceOptions<TNullable> & { policy?: TPolicy } & ([
      TNullable,
    ] extends [never]
      ? unknown
      : [TNullable] extends [true]
        ? { property: { nullable: true } }
        : unknown),
): EntityCtor<InstanceType<TBase> & WorkspaceMixinFields<TPolicy, TNullable>> {
  const hasCustomOptions =
    options !== undefined &&
    (options.property !== undefined ||
      (options.decorators?.length ?? 0) > 0 ||
      options.policy === false);

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & WorkspaceMixinFields<TPolicy, TNullable>
      >;
    }
  }

  const created = mixinTenant(base, {
    property: {
      ...(options?.property as Omit<
        MixinTenantPropertyOptions<Workspace, "workspace">,
        "entity" | "name"
      >),
      entity: () => Workspace,
      name: "workspace",
    },
    decorators: options?.decorators,
    policy:
      options?.policy === false
        ? false
        : { variable: DEFAULT_WORKSPACE_VARIABLE },
  });

  AuthResourceScope("workspace")(created);

  if (!hasCustomOptions) {
    mixinCache.set(base, created);
  }
  return created;
}
