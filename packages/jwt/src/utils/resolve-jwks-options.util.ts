import { Public } from "@nest-boot/common";

import type { JwksOptions } from "../interfaces/jwks-options.interface.js";
import type { ResolvedJwksOptions } from "../types/resolved-jwks-options.type.js";

const literalPath = /^\/(?:[A-Za-z0-9_~.-]+\/)*[A-Za-z0-9_~.-]+$/;

/**
 * Resolves JWKS HTTP endpoint routing and class decorator options with defaults.
 * @param options - User-supplied JWKS endpoint overrides.
 * @returns Validated JWKS endpoint options with defaults filled in.
 * @throws {Error} When `path` or `decorators` is invalid.
 */
export function resolveJwksOptions(
  options: JwksOptions = {},
): ResolvedJwksOptions {
  const { path = "/.well-known/jwks.json", decorators = [Public()] } = options;

  if (
    typeof path !== "string" ||
    path.trim() !== path ||
    !literalPath.test(path) ||
    /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)
  ) {
    throw new Error("JWKS path must be a literal absolute path");
  }
  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error("JWKS decorators must be an array of class decorators");
  }
  return { path, decorators };
}
