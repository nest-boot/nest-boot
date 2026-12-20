import type { EntityPrimaryKeyOptions } from "@nest-boot/database";

import type { JwtAlgorithm } from "../types/jwt-algorithm.type.js";

/** Runtime configuration for the standalone JWT module. */
export interface JwtModuleOptions extends EntityPrimaryKeyOptions {
  /** JWT issuer. Defaults to APP_URL. */
  issuer?: string;

  /** Signing key algorithm, defaulting to `"Ed25519"`. */
  alg?: JwtAlgorithm;

  /** How long a key signs new tokens, in seconds. Defaults to 30 days. */
  rotationInterval?: number;

  /** How long an expired signing key can still verify tokens, in seconds. Defaults to 30 days. */
  gracePeriod?: number;
}
