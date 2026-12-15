import type { JwtSigningKeyOptions } from "./jwt-signing-key-options.interface.js";
import type { JwtVerifyOptions } from "./jwt-verify-options.interface.js";

/** Issue an application token with the module issuer and a relative lifetime. */
export interface JwtSignOptions extends JwtVerifyOptions, JwtSigningKeyOptions {
  preserveClaims?: false;
  subject: string;
  expiresIn: number;
}
