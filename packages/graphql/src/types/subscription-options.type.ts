import type { QueryOptions } from "./query-options.type.js";

/**
 * Interface defining options that can be passed to `@Subscription()` decorator.
 */
export type SubscriptionOptions<T = any> = QueryOptions<T> & {
  /**
   * Filter messages function.
   */
  filter?: (
    payload: any,
    variables: any,
    context: any,
  ) => boolean | Promise<boolean>;
  /**
   * Resolve messages function (to transform payload/message shape).
   */
  resolve?: (
    payload: any,
    args: any,
    context: any,
    info: any,
    // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
  ) => any | Promise<any>;
};
