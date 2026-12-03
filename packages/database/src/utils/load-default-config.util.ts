import { DataloaderType } from "@mikro-orm/core";
import { Migrator } from "@mikro-orm/migrations";
import { TsMorphMetadataProvider } from "@mikro-orm/reflection";
import { SeedManager } from "@mikro-orm/seeder";
import { NotFoundException } from "@nestjs/common";
import { upperFirst } from "lodash-es";

import { EntityRepository } from "../repositories/entity.repository.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/**
 * Loads the framework defaults that do not select a database connection.
 * @returns Default database options, including driver selection and entity discovery.
 */
export function loadDefaultConfig() {
  return {
    extensions: [Migrator, SeedManager],
    colors: false,
    debug: false,
    dataloader: DataloaderType.ALL,
    entityRepository: EntityRepository,
    findOneOrFailHandler: (entityName: string) =>
      new NotFoundException(`${upperFirst(entityName)} not found`),
    timezone: "UTC",
    metadataProvider: TsMorphMetadataProvider,
    metadataCache: { enabled: false },
    schemaGenerator: {
      ignoreSchema: ["mastra"],
    },
    entities: ["dist/**/*.entity.js"],
    entitiesTs: ["src/**/*.entity.ts"],
    migrations: {
      path: "dist/database/migrations",
      pathTs: "src/database/migrations",
    },
    seeder: {
      path: "dist/database/seeders",
      pathTs: "src/database/seeders",
      defaultSeeder: "DatabaseSeeder",
      fileName: (className: string) => className,
    },
  } satisfies DatabaseModuleOptions;
}
