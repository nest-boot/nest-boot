import { DataloaderType, MetadataProvider } from "@mikro-orm/core";
import { Migrator } from "@mikro-orm/migrations";
import { NotFoundException } from "@nestjs/common";
import { upperFirst } from "lodash-es";

import { DEFAULT_MIGRATIONS_PATH } from "../database.constants.js";
import { EntityRepository } from "../repositories/entity.repository.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/**
 * Loads the framework defaults that do not select a database connection.
 * @param isDebug - Whether to log entity discovery and ordinary queries.
 * @returns Shared ORM defaults and the migration source directory.
 */
export function loadDefaultConfig(isDebug: boolean) {
  return {
    extensions: [Migrator],
    colors: false,
    debug: isDebug,
    slowQueryThreshold: 500,
    dataloader: DataloaderType.ALL,
    entityRepository: EntityRepository,
    findOneOrFailHandler: (entityName: string) =>
      new NotFoundException(`${upperFirst(entityName)} not found`),
    timezone: "UTC",
    metadataProvider: MetadataProvider,
    metadataCache: { enabled: false },
    schemaGenerator: {
      ignoreSchema: ["mastra"],
    },
    migrations: { path: DEFAULT_MIGRATIONS_PATH },
  } satisfies DatabaseModuleOptions;
}
