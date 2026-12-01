import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
} from "@mikro-orm/core";

/**
 * Checks whether an abstract ancestor of `base` already defines a permissive
 * RLS policy covering the `authenticated` role across `all` commands, throwing
 * when an inherited permissive policy only covers a single command.
 * @param base - Base entity constructor to inspect.
 * @returns `true` if a covering permissive policy is inherited, `false` otherwise.
 */
export function hasInheritedPermissivePolicy(
  base: EntityCtor<object>,
): boolean {
  let hasPartialCommand = false;
  let current: unknown = base;

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype
  ) {
    const schemaMeta = EntitySchema.REGISTRY.get(current)?.meta;
    const decoratorMeta = Object.hasOwn(current, MetadataStorage.META_SYMBOL)
      ? (current as unknown as Record<symbol, EntityMetadata | undefined>)[
          MetadataStorage.META_SYMBOL
        ]
      : undefined;

    for (const meta of [schemaMeta, decoratorMeta]) {
      if (!meta?.abstract || !meta.policies) {
        continue;
      }
      for (const policy of meta.policies) {
        if ((policy.type ?? "permissive") !== "permissive") {
          continue;
        }
        const inheritedRoles = policy.roles ?? [];
        const appliesToAuthenticated =
          inheritedRoles.length === 0 ||
          inheritedRoles.some(
            (role) =>
              role.toLowerCase() === "public" || role === "authenticated",
          );
        if (!appliesToAuthenticated) {
          continue;
        }
        if ((policy.command ?? "all") === "all") {
          return true;
        }
        hasPartialCommand = true;
      }
    }

    current = Object.getPrototypeOf(current);
  }

  if (hasPartialCommand) {
    throw new TypeError(
      "Cannot compose mixinTenant onto an abstract base with a partial-command permissive RLS policy",
    );
  }

  return false;
}
