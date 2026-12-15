import type { IncomingMessage } from "node:http";

import { RequestMethod } from "@nestjs/common";
import { pathToRegexp } from "path-to-regexp";

import type { MiddlewareOptions } from "../interfaces/index.js";
import type {
  MiddlewareFunction,
  MiddlewareInstanceOrFunction,
  MiddlewareRoute,
} from "../types/index.js";

/**
 * Compiles a subtree mount or a method-specific exact route once at startup.
 * @param route - Absolute path or HTTP method and pattern.
 * @returns A predicate for the pathname and request method.
 */
function compileRoute(route: MiddlewareRoute) {
  const subtree = typeof route === "string";
  if (!subtree && route.version !== undefined) {
    throw new TypeError(
      "Middleware routes use absolute paths and cannot specify a version.",
    );
  }
  const method =
    subtree || route.method === RequestMethod.ALL
      ? null
      : RequestMethod[route.method];
  const path = subtree ? route : route.path;
  const absolute = path.startsWith("/") ? path : "/" + path;
  const pattern = subtree ? absolute.replace(/\/+$/, "") || "/" : absolute;
  const { regexp } = pathToRegexp(pattern === "/*" ? "/{*path}" : pattern, {
    end: !subtree,
  });
  return (pathname: string, verb: string | undefined) =>
    (method === null || method === verb) &&
    ((subtree && pattern === "/") || regexp.test(pathname));
}

/**
 * Wraps one registration, preserving its receiver and any returned promise.
 * @param middleware - Function or injected middleware instance.
 * @param options - Route filters to compile before mounting the handler.
 * @returns Root-mounted adapter middleware.
 * @internal
 */
export function createMiddlewareHandler(
  middleware: MiddlewareInstanceOrFunction,
  options: MiddlewareOptions = {},
): MiddlewareFunction<IncomingMessage & { originalUrl?: string }> {
  const handler =
    typeof middleware === "function"
      ? middleware
      : middleware.use.bind(middleware);
  const include = options.include?.map(compileRoute);
  const exclude = options.exclude?.map(compileRoute);
  if (!include && !exclude?.length) {
    return handler;
  }
  return (req, res, next) => {
    const pathname = (req.originalUrl ?? req.url ?? "/").split("?", 1)[0];
    const matches = (test: ReturnType<typeof compileRoute>) =>
      test(pathname, req.method);
    if ((include && !include.some(matches)) || exclude?.some(matches)) {
      next();
      return;
    }
    return handler(req, res, next);
  };
}
