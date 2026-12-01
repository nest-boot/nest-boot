import type { EntityCtor, Ref } from "@mikro-orm/core";
import {
  type BaseEntity,
  mixinTenant,
  type TenantPolicyOptions,
} from "@nest-boot/database";

import { User } from "../entities/user.entity.js";
import type { MixinUserOptions } from "../interfaces/mixin-user-options.interface.js";
import type { WithUser } from "../interfaces/with-user.interface.js";

type UserMixinFields<TPolicy> = [TPolicy] extends [false]
  ? { user: Ref<User> }
  : WithUser;

const DEFAULT_USER_VARIABLE = "app.auth.user.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Builds the `mixinTenant` options preconfigured for user scoping.
 * @param options - Optional user mixin overrides.
 * @returns Options forwarded to `mixinTenant`.
 */
function buildTenantOptions(options?: MixinUserOptions) {
  return {
    property: {
      ...options?.property,
      entity: () => User,
      name: "user" as const,
    },
    ...(options?.decorators !== undefined
      ? { decorators: options.decorators }
      : {}),
    policy:
      options?.policy === false
        ? (false as const)
        : {
            variable: DEFAULT_USER_VARIABLE,
            ...options?.policy,
          },
  };
}

/**
 * Adds a required `user: Opt<Ref<User>>` relation, composite unique `(user, id)`
 * constraint, and native PostgreSQL RLS policy scoped to `app.auth.user.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class extending `base` with user scoping.
 */
export function mixinUser<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options?: MixinUserOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & UserMixinFields<TPolicy>> {
  const hasCustomOptions =
    options !== undefined && Object.keys(options).length > 0;

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & UserMixinFields<TPolicy>
      >;
    }
    const created = mixinTenant(base, buildTenantOptions());
    mixinCache.set(base, created);
    return created;
  }

  return mixinTenant(base, buildTenantOptions(options));
}
