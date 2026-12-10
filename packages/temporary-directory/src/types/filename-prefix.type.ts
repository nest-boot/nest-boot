/**
 * Rejects empty, dot-segment and path-like filename prefix literals.
 * Dynamic strings still require validation before filesystem use.
 * @template Value - Candidate filename prefix.
 */
export type FilenamePrefix<Value extends string> = Value extends
  | ""
  | "."
  | ".."
  | `${string}${"/" | "\\" | ":" | "\0"}${string}`
  ? never
  : Value;
