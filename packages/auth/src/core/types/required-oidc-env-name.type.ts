import type { REQUIRED_OIDC_ENV_NAMES } from "../constants/oidc.constants.js";

export type RequiredOidcEnvName = (typeof REQUIRED_OIDC_ENV_NAMES)[number];
