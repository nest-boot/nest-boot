import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
  type PolicyDef,
} from "@mikro-orm/core";

/**
 * Checks whether an abstract ancestor of `base` already defines a permissive
 * RLS policy covering `command` and overlapping `roles`.
 * @param base - Base entity constructor to inspect.
 * @param command - Target policy command being added.
 * @param roles - Target policy roles being added.
 * @returns `true` if a covering permissive policy is inherited.
 */
export function hasInheritedPermissivePolicy(
  base: EntityCtor<object>,
  command: NonNullable<PolicyDef["command"]>,
  roles: readonly string[],
): boolean {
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
      if (!meta?.abstract) {
        continue;
      }
      if (
        meta.policies?.some((policy) => {
          if ((policy.type ?? "permissive") !== "permissive") {
            return false;
          }
          const inheritedCommand = policy.command ?? "all";
          const coversCommand =
            inheritedCommand === "all" || inheritedCommand === command;
          if (!coversCommand) {
            return false;
          }
          const inheritedRoles = policy.roles ?? [];
          return (
            inheritedRoles.length === 0 ||
            roles.some((role) => inheritedRoles.includes(role))
          );
        })
      ) {
        return true;
      }
    }

    current = Object.getPrototypeOf(current);
  }

  return false;
}
