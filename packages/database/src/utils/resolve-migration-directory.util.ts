import { resolve } from "node:path";

import type { Configuration } from "@mikro-orm/core";

import { DEFAULT_MIGRATIONS_PATH } from "../database.constants.js";

/**
 * Resolves the output directory used by MikroORM's migration generator.
 * @param config - Application ORM configuration.
 * @param directory - Explicit output directory from the CLI.
 * @returns Absolute directory containing the generated migration.
 */
export function resolveMigrationDirectory(
  config: Configuration,
  directory?: string,
) {
  const { emit = "ts", path, pathTs } = config.get("migrations");
  return resolve(
    config.get("baseDir"),
    directory ??
      (emit === "ts" ? pathTs : undefined) ??
      path ??
      DEFAULT_MIGRATIONS_PATH,
  );
}
