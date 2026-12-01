import type { EntityCtor, Ref } from "@mikro-orm/core";
import { mixinTenant, type TenantPolicyOptions } from "@nest-boot/database";

import { User } from "../entities/user.entity.js";
import type { MixinUserOptions } from "../interfaces/mixin-user-options.interface.js";
import type { WithUser } from "../interfaces/with-user.interface.js";

type UserMixinFields<TPolicy> = [TPolicy] extends [false]
  ? { user: Ref<User> }
  : WithUser;

const DEFAULT_USER_VARIABLE = "app.auth.user.id";

const mixinCache = new WeakMap<EntityCtor<object>, EntityCtor<object>>();
let defaultStandaloneMixin: EntityCtor<WithUser> | undefined;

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
 * Adds a required `user: Opt<Ref<User>>` relation and native PostgreSQL
 * RLS policy scoped to `app.auth.user.id` without a base class.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class with user scoping.
 */
export function mixinUser<
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  options?: MixinUserOptions & { policy?: TPolicy },
): EntityCtor<UserMixinFields<TPolicy>>;
/**
 * Adds a required `user: Opt<Ref<User>>` relation and native PostgreSQL
 * RLS policy scoped to `app.auth.user.id` on top of `base`.
 * @param base - The class to extend when composing entity capabilities.
 * @param options - Optional property overrides, decorators, and RLS policy overrides.
 * @returns An abstract entity class extending `base` with user scoping.
 */
export function mixinUser<
  TBase extends EntityCtor<object>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  base: TBase,
  options?: MixinUserOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & UserMixinFields<TPolicy>>;
/**
 * Adds a required `user: Opt<Ref<User>>` relation and native PostgreSQL
 * RLS policy scoped to `app.auth.user.id`.
 * @param baseOrOptions - Optional base entity class or user mixin options.
 * @param maybeOptions - Optional user mixin options when `base` is provided.
 * @returns An abstract entity class with user scoping.
 */
export function mixinUser<
  TBase extends EntityCtor<object> = EntityCtor<object>,
  TPolicy extends false | TenantPolicyOptions | undefined = undefined,
>(
  baseOrOptions?: TBase | (MixinUserOptions & { policy?: TPolicy }),
  maybeOptions?: MixinUserOptions & { policy?: TPolicy },
): EntityCtor<InstanceType<TBase> & UserMixinFields<TPolicy>> {
  const hasBase = typeof baseOrOptions === "function";
  const base = hasBase ? baseOrOptions : undefined;
  const options = hasBase ? maybeOptions : baseOrOptions;
  const hasCustomOptions =
    options !== undefined && Object.keys(options).length > 0;

  if (!hasCustomOptions) {
    if (!base) {
      defaultStandaloneMixin ??= mixinTenant(buildTenantOptions());
      return defaultStandaloneMixin as EntityCtor<
        InstanceType<TBase> & UserMixinFields<TPolicy>
      >;
    }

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

  return (
    base
      ? mixinTenant(base, buildTenantOptions(options))
      : mixinTenant(buildTenantOptions(options))
  ) as EntityCtor<InstanceType<TBase> & UserMixinFields<TPolicy>>;
}
