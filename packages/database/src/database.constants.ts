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

export const MODULE_OPTIONS_TOKEN = Symbol("DatabaseModuleOptions");

export const DATABASE_FEATURE_REGISTRATION = Symbol(
  "DatabaseFeatureRegistration",
);
