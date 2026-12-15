/** Asymmetric algorithms accepted by the signing service. */
export const JWT_ALGORITHMS = [
  "Ed25519",
  "EdDSA",
  "ES256",
  "ES512",
  "PS256",
  "RS256",
] as const;

export type JwtAlgorithm = (typeof JWT_ALGORITHMS)[number];
