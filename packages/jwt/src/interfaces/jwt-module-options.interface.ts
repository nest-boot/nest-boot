import type { JwksOptions } from "./jwks-options.interface.js";

/** Configuration for the standalone JWT module. */
export interface JwtModuleOptions {
  /** JWT issuer. Defaults to APP_URL. */
  issuer?: string;
  /** Public JWKS route and signing key lifecycle. */
  jwks?: JwksOptions;
}
