import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";

export const CONNECTION_TARGET_OPTION_KEYS = [
  "dbName",
  "clientUrl",
  "host",
  "port",
  "user",
  "password",
  "replicas",
] as const satisfies readonly (keyof DatabaseModuleOptions)[];

export const MODULE_OPTIONS_TOKEN = Symbol("DATABASE_MODULE_OPTIONS");

export const DATABASE_FEATURE_REGISTRATION = Symbol(
  "DatabaseFeatureRegistration",
);

export const DATABASE_ASYNC_DRIVER = Symbol("DatabaseAsyncDriver");

export const REPOSITORY_ENTITY_METADATA = Symbol("RepositoryEntity");

export const INITIAL_CORE_METADATA = new WeakMap<
  object,
  { providers: unknown[]; exports: unknown[] }
>();

export const PGLITE_OWNERSHIP = new WeakMap<object, boolean>();
