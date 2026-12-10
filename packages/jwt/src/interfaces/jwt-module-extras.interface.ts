import type { JwksOptions } from "./jwks-options.interface.js";

/** Synchronous module extras for configuring the JWKS HTTP controller. */
export interface JwtModuleExtras {
  /**
   * Configures the public JWKS HTTP endpoint, or set to `false` to disable mounting `JwksController`.
   * Defaults to `{ path: "/.well-known/jwks.json", decorators: [Public()] }`.
   */
  jwks?: false | JwksOptions;
}
