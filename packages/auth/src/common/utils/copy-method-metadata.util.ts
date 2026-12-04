import "reflect-metadata";

import { isAsyncFunction } from "node:util/types";

import { ASYNC_METHOD_METADATA } from "../constants/async-method.constants.js";

/**
 * Preserves the original method name, async-function marker, and all own Reflect metadata keys on a wrapped function.
 * @param source - Original method function.
 * @param target - Newly created wrapper function.
 */
export function copyMethodMetadata(
  source: (...args: never[]) => unknown,
  target: (...args: never[]) => unknown,
): void {
  Object.defineProperty(target, "name", {
    value: source.name,
    configurable: true,
  });

  for (const key of Reflect.getOwnMetadataKeys(source)) {
    Reflect.defineMetadata(key, Reflect.getOwnMetadata(key, source), target);
  }

  if (isAsyncFunction(source)) {
    Reflect.defineMetadata(ASYNC_METHOD_METADATA, true, target);
  }
}
