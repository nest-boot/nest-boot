export const DEFAULT_MASTRA_SERVER_PREFIX = "/api/mastra";

export const MASTRA_CONTROLLER_TYPE = Symbol("MASTRA_CONTROLLER_TYPE");

export const MASTRA_EXTRAS_TOKEN = Symbol("MASTRA_MODULE_EXTRAS");

export const MODULE_OPTIONS_TOKEN = Symbol("MASTRA_MODULE_OPTIONS");

export const UNSUPPORTED_SERVER_KEYS = [
  "auth",
  "customRouteAuthConfig",
  "port",
  "host",
  "apiRoutes",
  "middleware",
  "cors",
  "apiPrefix",
] as const;

export const POSTGRES_PROTOCOLS = new Set(["postgres:", "postgresql:"]);
export const HTTP_PROTOCOLS = new Set(["http:", "https:"]);
