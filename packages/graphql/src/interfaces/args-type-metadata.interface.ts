/**
 * What a single `@Args()` parameter declared, recorded at decoration time.
 */
export interface ArgsTypeMetadata {
  index: number;
  /**
   * Name of the single argument the parameter binds to, or `undefined` when the
   * parameter receives the whole arguments object.
   */
  property?: string;
  /**
   * Explicit `type` option passed to `@Args()`, if any.
   */
  typeFn?: () => any;
}
