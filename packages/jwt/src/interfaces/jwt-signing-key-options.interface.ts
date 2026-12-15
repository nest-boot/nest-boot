import type { JwtAlgorithm } from "../types/jwt-algorithm.type.js";

export interface JwtSigningKeyOptions {
  /** Select the newest active key for this algorithm, or create one if needed. */
  signingAlgorithm?: JwtAlgorithm;
  /** Require this specific active key. If an algorithm is supplied it must match. */
  signingKeyId?: string;
}
