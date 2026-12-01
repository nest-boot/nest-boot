import type { EntityCtor, Ref } from "@mikro-orm/core";
import { type BaseEntity, mixinTenant } from "@nest-boot/database";

import { User } from "../entities/user.entity.js";
import type { MixinUserOptions } from "../interfaces/mixin-user-options.interface.js";
import type { WithUser } from "../interfaces/with-user.interface.js";

type UserMixinFields<TPolicy> = false extends TPolicy
  ? { user: Ref<User> }
  : WithUser;

const DEFAULT_USER_VARIABLE = "app.auth.user.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds a required `user: Opt<Ref<User>>` relation, composite unique `(user, id)`
 * constraint, and native PostgreSQL RLS policy scoped to `app.auth.user.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy toggle.
 * @returns An abstract entity class extending `base` with user scoping.
 */
export function mixinUser<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends boolean | undefined = undefined,
>(
  base: TBase,
  options?: MixinUserOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & UserMixinFields<TPolicy>> {
  const hasCustomOptions =
    options !== undefined &&
    (options.property !== undefined ||
      (options.decorators?.length ?? 0) > 0 ||
      options.policy === false);

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & UserMixinFields<TPolicy>
      >;
    }
    const created = mixinTenant(base, {
      property: { entity: () => User, name: "user" },
      policy: { variable: DEFAULT_USER_VARIABLE },
    });
    mixinCache.set(base, created);
    return created;
  }

  return mixinTenant(base, {
    property: {
      ...options?.property,
      entity: () => User,
      name: "user",
    },
    ...(options?.decorators !== undefined
      ? { decorators: options.decorators }
      : {}),
    policy:
      options?.policy === false ? false : { variable: DEFAULT_USER_VARIABLE },
  });
}
