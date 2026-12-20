import type { GraphQLRateLimitDriverInput } from "../interfaces/graphql-rate-limit-driver-input.interface.js";
import type { GraphQLRateLimitOptions } from "../interfaces/graphql-rate-limit-options.interface.js";

/**
 * @param input Resolved module settings or a direct adjustment to a built-in driver.
 * @throws {RangeError} When the bucket or its point values cannot be represented exactly.
 */
export function validateRateLimit(
  input: GraphQLRateLimitOptions | GraphQLRateLimitDriverInput,
) {
  for (const key of ["maximumAvailable", "restoreRate"] as const) {
    if (!Number.isSafeInteger(input[key]) || input[key] < 1) {
      throw new RangeError(`${key} must be a positive safe integer.`);
    }
  }
  if ("points" in input) {
    if (!Number.isSafeInteger(input.points)) {
      throw new RangeError("Signed rate limit points must be a safe integer.");
    }
    return;
  }
  for (const key of ["maxCost", "defaultCost"] as const) {
    if (!Number.isSafeInteger(input[key]) || input[key] < 0) {
      throw new RangeError(`${key} must be a non-negative safe integer.`);
    }
  }
}
