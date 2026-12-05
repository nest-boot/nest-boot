import "reflect-metadata";

import { isAsyncFunction } from "node:util/types";

import { ASYNC_METHOD_METADATA } from "../constants/async-method.constants.js";

/**
 * Determines whether a method (or an already-wrapped method) returns a Promise
 * either via the `async` keyword or via TypeScript `design:returntype` metadata.
 * @param fn - Original or previously wrapped method function.
 * @param target - Prototype or class target owning the method.
 * @param propertyKey - Method property key.
 * @returns `true` when synchronous authorization failures should return a rejected Promise.
 */
export function isAsyncMethod(
  fn: (...args: never[]) => unknown,
  target?: object,
  propertyKey?: string | symbol,
): boolean {
  if (
    isAsyncFunction(fn) ||
    Reflect.getOwnMetadata(ASYNC_METHOD_METADATA, fn) === true
  ) {
    return true;
  }

  return (
    target !== undefined &&
    propertyKey !== undefined &&
    Reflect.getMetadata("design:returntype", target, propertyKey) === Promise
  );
}
