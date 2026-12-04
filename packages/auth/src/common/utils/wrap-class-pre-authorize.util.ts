import "reflect-metadata";

import { PRE_AUTHORIZE_METADATA } from "../constants/pre-authorize.constants.js";
import type { PreAuthorizeMetadata } from "../types/pre-authorize-metadata.type.js";
import { wrapPreAuthorizeMethod } from "./wrap-pre-authorize-method.util.js";

const ROUTE_PATH_METADATA = "path";
const ROUTE_METHOD_METADATA = "method";
const GRAPHQL_RESOLVER_TYPE_METADATA = "graphql:resolver_type";
const GRAPHQL_RESOLVER_PROPERTY_METADATA = "graphql:resolve_property";

/**
 * Attaches class-level `@PreAuthorize` metadata and wraps NestJS HTTP/GraphQL handler
 * methods on `target.prototype` (including any inherited class requirements not yet
 * applied to overridden/added subclass handlers) without mutating any parent prototype.
 * @param target - Decorated class constructor.
 * @param requirement - Shorthand or predicate authorization requirement.
 */
export function wrapClassPreAuthorize(
  target: abstract new (...args: never[]) => unknown,
  requirement: PreAuthorizeMetadata,
): void {
  const existing = Reflect.getMetadata(PRE_AUTHORIZE_METADATA, target) as
    | PreAuthorizeMetadata[]
    | undefined;
  const allClassRequirements = [...(existing ?? []), requirement];
  Reflect.defineMetadata(PRE_AUTHORIZE_METADATA, allClassRequirements, target);

  const targetProto = target.prototype as object | undefined;
  if (!targetProto) {
    return;
  }

  const visited = new Set<string | symbol>();
  let proto: object | null = targetProto;
  while (proto && proto !== Object.prototype) {
    for (const key of Reflect.ownKeys(proto)) {
      if (key === "constructor" || visited.has(key)) {
        continue;
      }
      visited.add(key);

      const descriptor = Object.getOwnPropertyDescriptor(proto, key);
      if (!descriptor || typeof descriptor.value !== "function") {
        continue;
      }

      let fn = descriptor.value as (...args: unknown[]) => unknown;
      const isNestHandler =
        (Reflect.hasMetadata(ROUTE_PATH_METADATA, fn) &&
          Reflect.hasMetadata(ROUTE_METHOD_METADATA, fn)) ||
        Reflect.hasMetadata(GRAPHQL_RESOLVER_TYPE_METADATA, fn) ||
        Reflect.hasMetadata(GRAPHQL_RESOLVER_PROPERTY_METADATA, fn);

      if (!isNestHandler) {
        continue;
      }

      const appliedOnMethod = new Set(
        (Reflect.getMetadata(PRE_AUTHORIZE_METADATA, fn) as
          | PreAuthorizeMetadata[]
          | undefined) ?? [],
      );
      const missingRequirements = allClassRequirements.filter(
        (req) => !appliedOnMethod.has(req),
      );
      if (missingRequirements.length === 0) {
        continue;
      }
      for (const req of missingRequirements) {
        fn = wrapPreAuthorizeMethod(fn, req);
      }

      Object.defineProperty(targetProto, key, {
        ...descriptor,
        value: fn,
      });
    }
    proto = Object.getPrototypeOf(proto) as object | null;
  }
}
