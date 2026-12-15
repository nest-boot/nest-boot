import type { JwtSigningKeyOptions } from "./jwt-signing-key-options.interface.js";

/** Preserve complete claims supplied by a trusted protocol issuer. */
export interface JwtSignClaimsOptions extends JwtSigningKeyOptions {
  type: string;
  preserveClaims: true;
  audience?: never;
  subject?: never;
  expiresIn?: never;
}
