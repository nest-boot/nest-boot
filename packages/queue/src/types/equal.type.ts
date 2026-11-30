/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- Deferred conditional types distinguish exact parameter types from assignable ones. */
export type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
