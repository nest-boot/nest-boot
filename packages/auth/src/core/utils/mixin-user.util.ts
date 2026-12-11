import type { EntityCtor, Ref } from "@mikro-orm/core";
import {
  type BaseEntity,
  mixinTenant,
  type MixinTenantPropertyOptions,
} from "@nest-boot/database";

import { AuthResourceScope } from "../../common/decorators/auth-resource-scope.decorator.js";
import { User } from "../entities/user.entity.js";
import type { HasUser } from "../interfaces/has-user.interface.js";
import type { MixinUserOptions } from "../interfaces/mixin-user-options.interface.js";

type UserMixinFields<TPolicy, TNullable> = true extends TNullable
  ? HasUser<true>
  : false extends TPolicy
    ? { user: Ref<User> }
    : HasUser;

const DEFAULT_USER_VARIABLE = "app.auth.user.id";

const mixinCache = new WeakMap<EntityCtor<BaseEntity>, EntityCtor<object>>();

/**
 * Adds a `user` relation (`Opt<Ref<User>>` by default, or `Ref<User> | null` when
 * `property.nullable` is `true`), composite unique `(user, id)` constraint, and native
 * PostgreSQL RLS policy scoped to `app.auth.user.id` on top of `base`.
 * @param base - The `BaseEntity` subclass to extend.
 * @param options - Optional property overrides, decorators, and RLS policy toggle.
 * @returns An abstract entity class extending `base` with user scoping.
 */
export function mixinUser<
  TBase extends EntityCtor<BaseEntity>,
  TPolicy extends boolean | undefined = undefined,
  TNullable extends boolean | undefined = undefined,
>(
  base: TBase,
  options?: MixinUserOptions<TNullable> & { policy?: TPolicy } & ([
      TNullable,
    ] extends [never]
      ? unknown
      : [TNullable] extends [true]
        ? { property: { nullable: true } }
        : unknown),
): EntityCtor<InstanceType<TBase> & UserMixinFields<TPolicy, TNullable>> {
  const hasCustomOptions =
    options !== undefined &&
    (options.property !== undefined ||
      (options.decorators?.length ?? 0) > 0 ||
      options.policy === false);

  if (!hasCustomOptions) {
    const cached = mixinCache.get(base);
    if (cached) {
      return cached as EntityCtor<
        InstanceType<TBase> & UserMixinFields<TPolicy, TNullable>
      >;
    }
  }

  const created = mixinTenant(base, {
    property: {
      ...(options?.property as Omit<
        MixinTenantPropertyOptions<User, "user">,
        "entity" | "name"
      >),
      entity: () => User,
      name: "user",
    },
    decorators: options?.decorators,
    policy:
      options?.policy === false ? false : { variable: DEFAULT_USER_VARIABLE },
  });

  AuthResourceScope("user")(created);

  if (!hasCustomOptions) {
    mixinCache.set(base, created);
  }
  return created;
}
