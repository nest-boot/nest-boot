import "reflect-metadata";

import { isAsyncFunction } from "node:util/types";

import { ASYNC_METHOD_METADATA } from "../constants/async-method.constants.js";

/**
 * Determines whether a method (or an already-wrapped method) is an `async` function.
 * @param fn - Original or previously wrapped method function.
 * @returns `true` when synchronous authorization failures should return a rejected Promise.
 */
export function isAsyncMethod(fn: (...args: never[]) => unknown): boolean {
  return (
    isAsyncFunction(fn) ||
    Reflect.getOwnMetadata(ASYNC_METHOD_METADATA, fn) === true
  );
}
