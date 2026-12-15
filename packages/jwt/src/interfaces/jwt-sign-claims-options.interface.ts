/** Preserve complete claims supplied by a trusted protocol issuer. */
export interface JwtSignClaimsOptions {
  type: string;
  preserveClaims: true;
  audience?: never;
  subject?: never;
  expiresIn?: never;
}
