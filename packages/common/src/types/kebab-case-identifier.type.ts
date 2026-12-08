import type { LowercaseIdentifier } from "./lowercase-identifier.type.js";

/**
 * Validates a lowercase `kebab-case` ASCII identifier literal.
 *
 * Identifiers must start with a lowercase ASCII letter, contain only lowercase ASCII letters,
 * digits, and single hyphens, and must not end with a hyphen.
 * Invalid literals and non-literal string types evaluate to `never`.
 * @template Value - String literal or union of string literals to validate.
 */
export type KebabCaseIdentifier<Value extends string> = LowercaseIdentifier<
  Value,
  "-"
>;
