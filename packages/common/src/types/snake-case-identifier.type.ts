import type { LowercaseIdentifier } from "./lowercase-identifier.type.js";

/**
 * Validates a lowercase `snake_case` ASCII identifier literal.
 *
 * Identifiers must start with a lowercase ASCII letter, contain only lowercase ASCII letters,
 * digits, and single underscores, and must not end with an underscore.
 * Invalid literals and non-literal string types evaluate to `never`.
 * @template Value - String literal or union of string literals to validate.
 */
export type SnakeCaseIdentifier<Value extends string> = LowercaseIdentifier<
  Value,
  "_"
>;
