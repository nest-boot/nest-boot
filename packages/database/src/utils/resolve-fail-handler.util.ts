import {
  Configuration,
  type Dictionary,
  type EntityManager,
  type FilterQuery,
} from "@mikro-orm/core";
import { NotFoundException } from "@nestjs/common";
import { upperFirst } from "lodash-es";

type FailHandler<Entity extends object> = (
  entityName: string,
  where: Dictionary | FilterQuery<Entity>,
) => Error;

interface EntityManagerWithConfig {
  config?: {
    get?: (
      key: "findOneOrFailHandler" | "findExactlyOneOrFailHandler",
    ) => unknown;
  };
}

const defaultConfiguration = new Configuration({}, false);
const defaultMikroOrmHandlers = new Set<unknown>([
  defaultConfiguration.get("findOneOrFailHandler"),
  defaultConfiguration.get("findExactlyOneOrFailHandler"),
]);

/**
 * Resolves the failure handler for repository `OrFail` lookups, honoring per-call
 * `failHandler` first, then an explicitly configured `EntityManager` handler, and
 * finally Nest Boot's `NotFoundException` default when MikroORM uses its built-in handler.
 * @template Entity - The entity type targeted by the repository lookup.
 * @param rootEm - Root repository `EntityManager`.
 * @param contextEm - Active contextual `EntityManager`.
 * @param failHandler - Optional per-call `failHandler` override.
 * @param strict - Whether `findOneOrFail` was invoked with `strict: true`.
 * @returns Resolved failure handler function.
 */
export function resolveFailHandler<Entity extends object>(
  rootEm: EntityManager,
  contextEm: EntityManager,
  failHandler?: FailHandler<Entity>,
  strict?: boolean,
): FailHandler<Entity> {
  if (failHandler) {
    return failHandler;
  }

  const key = strict ? "findExactlyOneOrFailHandler" : "findOneOrFailHandler";
  const configured =
    (contextEm as EntityManagerWithConfig).config?.get?.(key) ??
    (rootEm as EntityManagerWithConfig).config?.get?.(key);

  if (
    typeof configured === "function" &&
    !defaultMikroOrmHandlers.has(configured)
  ) {
    return configured as FailHandler<Entity>;
  }

  return (entityName: string) =>
    new NotFoundException(`${upperFirst(entityName)} not found`);
}
