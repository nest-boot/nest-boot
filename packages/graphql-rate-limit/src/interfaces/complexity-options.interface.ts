/** Options for the `@Complexity` decorator. */
export interface ComplexityOptions {
  /** Base complexity value for the field or resolver. */
  value?: number;
  /** Argument names whose values multiply the complexity (e.g. `["first"]`). */
  multipliers?: string[];
}
