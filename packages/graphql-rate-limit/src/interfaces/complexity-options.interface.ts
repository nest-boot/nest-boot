/** Options for the `@Complexity` decorator. */
export interface ComplexityOptions {
  /** Base complexity value for the field or resolver. */
  value?: number;
  /** Argument paths whose numeric values or array lengths multiply the estimate. */
  multipliers?: string[];
}
