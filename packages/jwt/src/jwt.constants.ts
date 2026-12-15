/** Public path used by the default JWT controller and OAuth discovery. */
export const DEFAULT_JWKS_PATH = "/.well-known/jwks.json";

/** Injection token for the public path registered by JwtModule. */
export const JWKS_PATH = Symbol("JWKS_PATH");

export const MODULE_OPTIONS_TOKEN = Symbol("JWT_MODULE_OPTIONS");
