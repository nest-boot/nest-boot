import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
  type PolicyDef,
} from "@mikro-orm/core";

/**
 * Checks whether an abstract ancestor of `base` already defines a permissive
 * RLS policy covering `command` and `roles`, throwing when an inherited
 * permissive policy only partially overlaps.
 * @param base - Base entity constructor to inspect.
 * @param command - Target policy command being added.
 * @param roles - Target policy roles being added.
 * @returns `true` if a covering permissive policy is inherited, `false` if none overlap.
 */
export function hasInheritedPermissivePolicy(
  base: EntityCtor<object>,
  command: NonNullable<PolicyDef["command"]>,
  roles: readonly string[],
): boolean {
  const targetTouchesPublic = roles.some(
    (role) => role.toLowerCase() === "public",
  );
  let hasPartialOverlap = false;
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
        const inheritedCommand = policy.command ?? "all";
        const commandsOverlap =
          inheritedCommand === "all" ||
          command === "all" ||
          inheritedCommand === command;
        if (!commandsOverlap) {
          continue;
        }

        const inheritedRoles = policy.roles ?? [];
        const inheritedIsPublic =
          inheritedRoles.length === 0 ||
          inheritedRoles.some((role) => role.toLowerCase() === "public");
        const rolesOverlap =
          inheritedIsPublic ||
          targetTouchesPublic ||
          roles.some((role) => inheritedRoles.includes(role));
        if (!rolesOverlap) {
          continue;
        }

        const coversCommand =
          inheritedCommand === "all" || inheritedCommand === command;
        const coversRoles =
          inheritedIsPublic ||
          (!targetTouchesPublic &&
            roles.every((role) => inheritedRoles.includes(role)));
        if (coversCommand && coversRoles) {
          return true;
        }

        hasPartialOverlap = true;
      }
    }

    current = Object.getPrototypeOf(current);
  }

  if (hasPartialOverlap) {
    throw new TypeError(
      "Ambiguous inherited permissive RLS policy; pass policy.type ('permissive' or 'restrictive') explicitly",
    );
  }

  return false;
}
