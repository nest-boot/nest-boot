import type { REQUIRED_OIDC_ENV_NAMES } from "../utils/oidc.constants.js";

export type RequiredOidcEnvName = (typeof REQUIRED_OIDC_ENV_NAMES)[number];
