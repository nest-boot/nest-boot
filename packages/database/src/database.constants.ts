import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";

export const DEFAULT_MIGRATIONS_PATH = "src/database/migrations";

export const CONNECTION_TARGET_OPTION_KEYS = [
  "dbName",
  "clientUrl",
  "host",
  "port",
  "user",
  "password",
  "replicas",
] as const satisfies readonly (keyof DatabaseModuleOptions)[];

export const BASE_MODULE_OPTIONS_TOKEN = Symbol("DatabaseRootOptions");

export const MODULE_OPTIONS_TOKEN = Symbol("DATABASE_MODULE_OPTIONS");

export const DATABASE_FEATURE_REGISTRATION = Symbol(
  "DatabaseFeatureRegistration",
);

export const DATABASE_ASYNC_DRIVER = Symbol("DatabaseAsyncDriver");

export const DATABASE_ORM = Symbol("DatabaseOrm");

export const DATABASE_ENTITY_MANAGER = Symbol("DatabaseEntityManager");

export const REPOSITORY_ENTITY_METADATA = Symbol("RepositoryEntity");

export const AUTO_LOAD_REPOSITORY_ENTITY = Symbol("AutoLoadRepositoryEntity");

export const PGLITE_OWNERSHIP = new WeakMap<object, boolean>();

export const RESOURCE_OWNER_TYPE = Symbol("ResourceOwnerType");
