import type { JwtAlgorithm } from "../types/jwt-algorithm.type.js";

/** Normalized JWT runtime options used by {@link JwtService}. */
export interface ResolvedJwtOptions {
  /** JWT issuer. */
  issuer?: string;

  /** Signing key algorithm. */
  alg: JwtAlgorithm;

  /** Key rotation interval in seconds. */
  rotationInterval: number;

  /** Key grace period in seconds. */
  gracePeriod: number;
}
