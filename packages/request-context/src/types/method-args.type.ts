/**
 * Helper type that extracts the argument types of a method.
 */
export type MethodArgs<T, M extends keyof T> = T[M] extends (
  ...args: infer A
) => any
  ? A
  : never;
