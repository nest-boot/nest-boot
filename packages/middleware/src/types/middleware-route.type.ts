import type { RequestMethod } from "@nestjs/common";

/** Absolute subtree path or an exact route pattern with an HTTP method. */
export type MiddlewareRoute =
  | string
  | { path: string; method: RequestMethod; version?: never };
