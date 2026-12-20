/** Own cost of one resolver invocation, excluding its descendants. */
export type Cost<Args = Record<string, unknown>> =
  | number
  | ((args: Args) => number);
