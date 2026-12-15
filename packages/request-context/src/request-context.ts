import "@nestjs/core";

import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

import type { ModuleRef } from "@nestjs/core";
import { InvalidClassScopeException } from "@nestjs/core/errors/exceptions/invalid-class-scope.exception";
import { UnknownElementException } from "@nestjs/core/errors/exceptions/unknown-element.exception";

import type { RequestContextCreateOptions } from "./types/request-context-create-options.type.js";
import type { RequestContextMiddlewareType } from "./types/request-context-middleware-type.type.js";
import type { RequestContextRunOptions } from "./types/request-context-run-options.type.js";
import type { RequestContextToken } from "./types/request-context-token.type.js";

/**
 * Any JavaScript value except `undefined`.
 * @internal
 */
type DefinedRequestContextValue =
  | bigint
  | boolean
  | null
  | number
  | object
  | string
  | symbol;

/**
 * Excludes `undefined` from `T`, including broad types such as `unknown` and `void`.
 * @internal
 */
type NonUndefined<T> = 0 extends 1 & T
  ? T
  : unknown extends T
    ? DefinedRequestContextValue
    : T extends undefined
      ? never
      : undefined extends T
        ? never
        : T;

/**
 * RequestContext provides a way to store and access request-scoped data
 * throughout the lifecycle of a request using AsyncLocalStorage.
 *
 * This is useful for storing data like the current user, request ID,
 * database transactions, and other request-specific information that
 * needs to be accessed across different parts of the application.
 * @example Basic usage
 * ```typescript
 * import { RequestContext } from '@nest-boot/request-context';
 *
 * // Get the current request ID
 * const requestId = RequestContext.id;
 *
 * // Store a value in the context
 * RequestContext.set('userId', 123);
 *
 * // Retrieve a value from the context
 * const userId = RequestContext.get<number>('userId');
 * ```
 * @example Running code in a new context
 * ```typescript
 * await RequestContext.run(
 *   async (ctx) => {
 *     ctx.set('jobId', 'abc123');
 *     await processJob();
 *   },
 *   { type: 'job' },
 * );
 * ```
 * @example Creating a child context
 * ```typescript
 * await RequestContext.run(async (childCtx) => {
 *   // Child context inherits values from parent
 *   // but can have its own values that don't affect parent
 *   childCtx.set('tempValue', 'only in child');
 * });
 * ```
 */
export class RequestContext {
  /**
   * Unique identifier for this request context.
   * Automatically generated as a UUID if not provided.
   */
  readonly id: string;

  /**
   * Application-level lifecycle category for this context.
   *
   * Contexts created by the built-in HTTP request middleware and interceptor
   * use `"http"`. Other integrations may use lifecycle categories such as
   * `"queue"` or `"command"`, and callers may define their own categories. This
   * value is independent from the NestJS execution context type.
   */
  readonly type: string;

  /**
   * Parent context, if this is a child context.
   * Values not found in this context will be looked up in the parent.
   */
  readonly parent?: RequestContext;

  /**
   * Nest module reference used after contextual lookup to resolve singleton providers.
   * @internal
   */
  private readonly moduleRef?: ModuleRef;

  /**
   * Internal storage map for context values.
   * @internal
   */
  private readonly container = new Map<RequestContextToken, unknown>();

  /**
   * Token aliases registered directly on this context.
   * @internal
   */
  private readonly aliases = new Map<
    RequestContextToken,
    RequestContextToken
  >();

  /**
   * Sentinel value stored when a token is explicitly deleted in a context.
   * @internal
   */
  private static readonly DELETED = Symbol("RequestContext.DELETED");

  /**
   * Async local storage backing the request context.
   * @internal
   */
  private static readonly storage = new AsyncLocalStorage<RequestContext>();

  /**
   * Registered middlewares and their declared dependencies keyed by name.
   * @internal
   */
  private static readonly middlewares = new Map<
    string,
    {
      dependencies: string[];
      middleware: RequestContextMiddlewareType;
    }
  >();

  /**
   * Topologically-sorted middleware execution stack.
   * @internal
   */
  private static middlewaresStack: RequestContextMiddlewareType[] = [];

  /**
   * Creates a new RequestContext instance.
   * @param options - Options for creating the request context (id, type, parent, moduleRef)
   * @throws {Error} if no `type` is provided and no `parent` context is supplied
   */
  constructor(options: RequestContextCreateOptions) {
    const type = options.type ?? options.parent?.type;

    if (typeof type === "undefined") {
      throw new Error(
        "Request context type is required without a parent context",
      );
    }

    this.id = options.id ?? options.parent?.id ?? randomUUID();
    this.type = type;
    this.parent = options.parent;
    this.moduleRef = options.moduleRef;

    if (this.parent) {
      for (const [aliasToken, targetToken] of this.parent.aliases) {
        this.aliases.set(aliasToken, targetToken);
      }
    }
  }

  /**
   * Gets a value from the context by its token.
   * Alias tokens are resolved to their final canonical token. If no value is
   * found in this context, the parent context and Nest `moduleRef` are used.
   * @template T - The expected type of the value
   * @param token - The key to look up (string, symbol, function, or class)
   * @returns The value if found, otherwise undefined
   * @example
   * ```typescript
   * const ctx = RequestContext.current();
   * const user = ctx.get<User>('currentUser');
   * const service = ctx.get(MyService);
   * ```
   */
  get<T>(token: RequestContextToken<T>): T | undefined {
    const resolvedToken = this.resolveToken(token);
    const contextValue = this.findContextValue(resolvedToken);

    if (contextValue.found) {
      return contextValue.value as T | undefined;
    }

    return this.resolveDependency(resolvedToken) as T | undefined;
  }

  /**
   * Gets a value from the context by its token, throwing an error if not found.
   * Alias tokens are resolved to their final canonical token. If no value is
   * found in this context, the parent context and dependency resolver are used.
   * Explicit `null` values are returned as-is; only `undefined` (unset or deleted)
   * triggers an error.
   * @template T - The expected type of the value
   * @param token - The key to look up (string, symbol, function, or class)
   * @param error - Optional custom error instance or factory to throw when missing
   * @returns The resolved value
   * @throws {Error} if no value is found for the token
   * @example
   * ```typescript
   * const ctx = RequestContext.current();
   * const user = ctx.getOrThrow(User);
   * const req = ctx.getOrThrow<Request>(REQUEST);
   * ```
   */
  getOrThrow<T>(
    token: RequestContextToken<T>,
    error?: Error | (() => Error),
  ): NonUndefined<T> {
    const value = this.get(token);

    if (typeof value === "undefined") {
      if (typeof error === "function") {
        throw error();
      }

      if (typeof error !== "undefined") {
        throw error;
      }

      const resolvedToken = this.resolveToken(token);
      const formattedToken = RequestContext.formatToken(token);
      const tokenLabel =
        resolvedToken === token
          ? formattedToken
          : `${formattedToken} (resolved to ${RequestContext.formatToken(resolvedToken)})`;

      throw new Error(
        `Request context value for token ${tokenLabel} is not set`,
      );
    }

    return value as NonUndefined<T>;
  }

  /**
   * Finds an explicitly stored value without resolving aliases or providers.
   * @param token - Token used to identify the requested value.
   * @returns Lookup result distinguishing an absent token from a stored or deleted entry.
   */
  private findContextValue(token: RequestContextToken): {
    found: boolean;
    value: unknown;
  } {
    if (this.container.has(token)) {
      const value: unknown = this.container.get(token);

      return {
        found: true,
        value: value === RequestContext.DELETED ? undefined : value,
      };
    }

    return (
      this.parent?.findContextValue(token) ?? {
        found: false,
        value: undefined,
      }
    );
  }

  /**
   * Resolves a singleton provider through this context's `moduleRef` before falling back to parents.
   * @param token - Token used to identify the requested value.
   * @returns Provider resolved from the Nest module reference, if available.
   */
  private resolveDependency(token: RequestContextToken): unknown {
    if (typeof this.moduleRef !== "undefined") {
      try {
        const value: unknown = this.moduleRef.get(token, {
          strict: false,
        });

        if (typeof value !== "undefined") {
          return value;
        }
      } catch (error) {
        if (
          !(error instanceof UnknownElementException) &&
          !(error instanceof InvalidClassScopeException)
        ) {
          throw error;
        }
      }
    }

    return this.parent?.resolveDependency(token);
  }

  /**
   * Resolves an alias chain and rejects circular aliases.
   * @param aliasToken - Alias whose target should be resolved.
   * @returns Final token after following the alias chain.
   */
  private resolveToken(aliasToken: RequestContextToken): RequestContextToken {
    let targetToken = this.aliases.get(aliasToken);

    if (typeof targetToken === "undefined") {
      return aliasToken;
    }

    const path = [aliasToken];
    const seen = new Map<RequestContextToken, number>([[aliasToken, 0]]);

    while (true) {
      path.push(targetToken);

      const cycleStart = seen.get(targetToken);

      if (typeof cycleStart !== "undefined") {
        const cycle = path
          .slice(cycleStart)
          .map((currentToken) => RequestContext.formatToken(currentToken))
          .join(" -> ");

        throw new Error(`Circular request context alias detected: ${cycle}`);
      }

      seen.set(targetToken, path.length - 1);

      const nextToken = this.aliases.get(targetToken);

      if (typeof nextToken === "undefined") {
        return targetToken;
      }

      targetToken = nextToken;
    }
  }

  /**
   * Formats a token for use in alias validation errors.
   * @param token - Token used to identify the requested value.
   * @returns Readable token label used in diagnostics.
   */
  private static formatToken(token: RequestContextToken): string {
    if (typeof token === "string") {
      return JSON.stringify(token);
    }

    if (typeof token === "symbol") {
      return token.toString();
    }

    return token.name || "(anonymous function)";
  }

  /**
   * Sets a value in the context.
   * Alias tokens are resolved to their final canonical token before storage.
   * `undefined` is not supported; use {@link delete} to remove a value instead.
   * @template T - The type of the value
   * @param typeOrToken - The token to resolve and store the value under
   * @param value - The value to store (must not be `undefined`)
   * @throws {TypeError} if `value` is `undefined`
   * @example
   * ```typescript
   * const ctx = RequestContext.current();
   * ctx.set('userId', 123);
   * ctx.set(UserService, userServiceInstance);
   * ```
   */
  set<T>(
    typeOrToken: RequestContextToken<T>,
    value: T & DefinedRequestContextValue,
  ): void {
    if (typeof value === "undefined") {
      throw new TypeError(
        "Request context value cannot be undefined; use delete() instead",
      );
    }

    this.container.set(this.resolveToken(typeOrToken), value);
  }

  /**
   * Marks a token as deleted in this context, shadowing any value from parent
   * contexts or Nest `moduleRef` so subsequent lookups return `undefined`.
   * Alias tokens are resolved to their final canonical token before deletion.
   * @param token - The token to delete from this context
   * @example
   * ```typescript
   * const ctx = RequestContext.current();
   * ctx.delete(User);
   * ctx.get(User); // undefined
   * ```
   */
  delete(token: RequestContextToken): void {
    this.container.set(this.resolveToken(token), RequestContext.DELETED);
  }

  /**
   * Removes any local override or deletion for a token in this context,
   * restoring fallback lookup through parent contexts and Nest `moduleRef`.
   * Alias tokens are resolved to their final canonical token before reset.
   * @param token - The token to reset in this context
   * @example
   * ```typescript
   * await RequestContext.run((childCtx) => {
   *   childCtx.delete(User);
   *   childCtx.reset(User); // falls back to parent User again
   * });
   * ```
   */
  reset(token: RequestContextToken): void {
    this.container.delete(this.resolveToken(token));
  }

  /**
   * Registers an alias for another token in this context.
   * The alias token is resolved to the canonical target token. Child contexts
   * snapshot inherited aliases when they are created and may override them
   * without modifying their parent.
   * @param aliasToken - The token consumers use to request the value
   * @param targetToken - The canonical token that provides the value
   * @throws {Error} if the alias would create a circular alias chain
   * @example
   * ```typescript
   * context.alias(BaseUser, User);
   * context.set(BaseUser, user);
   * context.get(User); // user
   * ```
   */
  alias(
    aliasToken: RequestContextToken,
    targetToken: RequestContextToken,
  ): void {
    const hadAlias = this.aliases.has(aliasToken);
    const previousTarget = this.aliases.get(aliasToken);

    this.aliases.set(aliasToken, targetToken);

    try {
      this.resolveToken(aliasToken);
    } catch (error) {
      if (hadAlias && typeof previousTarget !== "undefined") {
        this.aliases.set(aliasToken, previousTarget);
      } else {
        this.aliases.delete(aliasToken);
      }

      throw error;
    }
  }

  /**
   * Cancels an alias in this context.
   * An inherited alias is removed only from this context; existing parent and
   * child snapshots remain unchanged. Registering the alias again re-enables it.
   * @param aliasToken - The alias token to cancel
   * @example
   * ```typescript
   * context.unalias(BaseUser);
   * ```
   */
  unalias(aliasToken: RequestContextToken): void {
    this.aliases.delete(aliasToken);
  }

  /**
   * Gets a value from the context, or sets it if not present.
   * Alias tokens are resolved to the same canonical token for both operations.
   * @template T - The type of the value
   * @param typeOrToken - The key to look up or store under
   * @param value - The value to set if not already present (must not be `undefined`)
   * @returns The existing value or the newly set value
   * @throws {TypeError} if `value` is `undefined` and the token is not already set
   * @example
   * ```typescript
   * const ctx = RequestContext.current();
   * const cache = ctx.getOrSet('cache', new Map());
   * ```
   */
  getOrSet<T>(
    typeOrToken: RequestContextToken<T>,
    value: T & DefinedRequestContextValue,
  ): NonUndefined<T> {
    if (typeof value === "undefined") {
      throw new TypeError("Request context value cannot be undefined");
    }

    const existing = this.get<T>(typeOrToken);

    if (typeof existing !== "undefined") {
      return existing as NonUndefined<T>;
    }

    this.set(typeOrToken, value);

    return value as NonUndefined<T>;
  }

  /**
   * Gets a value from the current context by its key.
   * Static method that accesses the current context automatically.
   * @template T - The expected type of the value
   * @param key - The key to look up
   * @returns The value if found, otherwise undefined
   * @throws {Error} if no request context is active
   * @example
   * ```typescript
   * const userId = RequestContext.get<number>('userId');
   * ```
   */
  static get<T>(key: RequestContextToken<T>): T | undefined {
    const ctx = this.current();

    return ctx.get(key);
  }

  /**
   * Gets a value from the current context by its key, throwing an error if not found.
   * Static method that accesses the current context automatically.
   * @template T - The expected type of the value
   * @param key - The key to look up
   * @param error - Optional custom error instance or factory to throw when missing
   * @returns The resolved value
   * @throws {Error} if no request context is active or no value is found
   * @example
   * ```typescript
   * const user = RequestContext.getOrThrow(User);
   * ```
   */
  static getOrThrow<T>(
    key: RequestContextToken<T>,
    error?: Error | (() => Error),
  ): NonUndefined<T> {
    const ctx = this.current();

    return ctx.getOrThrow(key, error);
  }

  /**
   * Sets a value in the current context.
   * Static method that accesses the current context automatically.
   * `undefined` is not supported; use {@link delete} to remove a value instead.
   * @template T - The type of the value
   * @param key - The key to store the value under
   * @param value - The value to store (must not be `undefined`)
   * @throws {Error} if no request context is active
   * @throws {TypeError} if `value` is `undefined`
   * @example
   * ```typescript
   * RequestContext.set('userId', 123);
   * ```
   */
  static set<T>(
    key: RequestContextToken<T>,
    value: T & DefinedRequestContextValue,
  ): void {
    this.current().set(key, value);
  }

  /**
   * Marks a token as deleted in the current context, shadowing any value from
   * parent contexts or Nest `moduleRef` so subsequent lookups return `undefined`.
   * @param key - The token to delete from the current context
   * @throws {Error} if no request context is active
   * @example
   * ```typescript
   * RequestContext.delete(User);
   * ```
   */
  static delete(key: RequestContextToken): void {
    this.current().delete(key);
  }

  /**
   * Removes any local override or deletion for a token in the current context,
   * restoring fallback lookup through parent contexts and Nest `moduleRef`.
   * @param key - The token to reset in the current context
   * @throws {Error} if no request context is active
   * @example
   * ```typescript
   * RequestContext.reset(User);
   * ```
   */
  static reset(key: RequestContextToken): void {
    this.current().reset(key);
  }

  /**
   * Registers a token alias in the current context.
   * @param aliasToken - The token consumers use to request the value
   * @param targetToken - The canonical token that provides the value
   * @throws {Error} if no request context is active or the alias creates a cycle
   * @example
   * ```typescript
   * RequestContext.alias(BaseUser, User);
   * ```
   */
  static alias(
    aliasToken: RequestContextToken,
    targetToken: RequestContextToken,
  ): void {
    this.current().alias(aliasToken, targetToken);
  }

  /**
   * Cancels a token alias in the current context.
   * @param aliasToken - The alias token to cancel
   * @throws {Error} if no request context is active
   * @example
   * ```typescript
   * RequestContext.unalias(BaseUser);
   * ```
   */
  static unalias(aliasToken: RequestContextToken): void {
    this.current().unalias(aliasToken);
  }

  /**
   * Gets a value from the current context, or sets it if not present.
   * Static method that accesses the current context automatically.
   * @template T - The type of the value
   * @param key - The key to look up or store under
   * @param value - The value to set if not already present (must not be `undefined`)
   * @returns The existing value or the newly set value
   * @throws {Error} if no request context is active
   * @throws {TypeError} if `value` is `undefined` and the token is not already set
   * @example
   * ```typescript
   * const cache = RequestContext.getOrSet('cache', new Map());
   * ```
   */
  static getOrSet<T>(
    key: RequestContextToken<T>,
    value: T & DefinedRequestContextValue,
  ): NonUndefined<T> {
    const ctx = this.current();

    return ctx.getOrSet(key, value);
  }

  /**
   * Gets the ID of the current request context.
   * @returns The unique identifier of the current context
   * @throws {Error} if no request context is active
   * @example
   * ```typescript
   * console.log(`Processing request ${RequestContext.id}`);
   * ```
   */
  static get id() {
    return this.current().id;
  }

  /**
   * Gets the current request context.
   * @returns The current RequestContext instance
   * @throws {Error} if no request context is active
   * @example
   * ```typescript
   * const ctx = RequestContext.current();
   * console.log(ctx.type); // 'http'
   * ```
   */
  static current(): RequestContext {
    const ctx = this.storage.getStore();

    if (typeof ctx === "undefined") {
      throw new Error("Request context is not active");
    }

    return ctx;
  }

  /**
   * Checks if a request context is currently active.
   * @returns true if a context is active, false otherwise
   * @example
   * ```typescript
   * if (RequestContext.isActive()) {
   *   const userId = RequestContext.get('userId');
   * }
   * ```
   */
  static isActive(): boolean {
    return !!this.storage.getStore();
  }

  /**
   * Runs a callback within a request context.
   *
   * - Passing a `RequestContext` instance runs that context directly.
   * - Passing options or omitting the second argument inherits from the active
   *   context by default (`parent: undefined`), detaches into a fresh root
   *   context when `parent: null`, or uses a custom parent when `parent` is a
   *   `RequestContext` instance.
   * - Registered middlewares execute for root contexts (`ctx.parent === undefined`)
   *   and are skipped for child contexts (`ctx.parent !== undefined`).
   * @template T - The return type of the callback
   * @param callback - The function to execute within the context
   * @param contextOrOptions - Existing RequestContext instance or options for creating one
   * @returns A promise resolving to the callback's return value
   * @throws {Error} if no parent context is resolved and no `type` is provided
   * @example Running in a new root context
   * ```typescript
   * const result = await RequestContext.run(
   *   async (ctx) => {
   *     ctx.set('jobId', 'abc123');
   *     return await processJob();
   *   },
   *   { type: 'job' },
   * );
   * ```
   * @example Inheriting from the active context
   * ```typescript
   * await RequestContext.run(async (childCtx) => {
   *   childCtx.set('tempData', 'child only');
   * });
   * ```
   */
  static async run<T>(
    callback: (ctx: RequestContext) => T | Promise<T>,
    contextOrOptions?: RequestContext | RequestContextRunOptions,
  ): Promise<T> {
    const ctx =
      contextOrOptions instanceof RequestContext
        ? contextOrOptions
        : new RequestContext({
            id: contextOrOptions?.id,
            moduleRef: contextOrOptions?.moduleRef,
            parent:
              contextOrOptions?.parent === null
                ? undefined
                : (contextOrOptions?.parent ?? this.storage.getStore()),
            type: contextOrOptions?.type,
          } as RequestContextCreateOptions);

    if (ctx.parent) {
      return await this.storage.run(ctx, () => callback(ctx));
    }

    const stack = this.middlewaresStack;
    let i = 0;

    const next = async (): Promise<T> => {
      const middleware = stack[i++];
      return typeof middleware === "undefined"
        ? await callback(ctx)
        : await middleware<T>(ctx, next);
    };

    return await this.storage.run(ctx, next);
  }

  /**
   * Registers a middleware to be executed when running a request context.
   * Middlewares are executed in dependency order.
   * @param name - Unique name for the middleware
   * @param middleware - The middleware function to register
   * @param dependencies - Names of middlewares that must run before this one
   * @example
   * ```typescript
   * RequestContext.registerMiddleware(
   *   'auth',
   *   async (ctx, next) => {
   *     ctx.set('user', await loadUser());
   *     return next();
   *   }
   * );
   *
   * // Middleware with dependencies
   * RequestContext.registerMiddleware(
   *   'permissions',
   *   async (ctx, next) => {
   *     const user = ctx.get('user');
   *     ctx.set('permissions', await loadPermissions(user));
   *     return next();
   *   },
   *   ['auth'] // Runs after 'auth' middleware
   * );
   * ```
   */
  static registerMiddleware(
    name: string,
    middleware: RequestContextMiddlewareType,
    dependencies?: string[],
  ): void {
    const previous = this.middlewares.get(name);

    this.middlewares.set(name, {
      dependencies: dependencies ?? [],
      middleware,
    });

    try {
      this.generateMiddlewaresStack();
    } catch (error) {
      if (typeof previous !== "undefined") {
        this.middlewares.set(name, previous);
      } else {
        this.middlewares.delete(name);
      }

      throw error;
    }
  }

  /**
   * Resolves middleware dependencies via topological sort.
   * @param name - Middleware name currently being resolved.
   * @param resolved - Middlewares whose dependencies have already been resolved.
   * @param seen - Middlewares currently on the active DFS recursion stack.
   * @internal
   */
  private static resolveDependencies(
    name: string,
    resolved: Set<string>,
    seen: Set<string>,
  ): void {
    if (seen.has(name)) {
      throw new Error(`Circular dependency detected: ${name}`);
    }
    seen.add(name);

    const deps = this.middlewares.get(name)?.dependencies ?? [];
    for (const dep of deps) {
      if (!resolved.has(dep)) {
        this.resolveDependencies(dep, resolved, seen);
      }
    }

    seen.delete(name);
    resolved.add(name);
  }

  /**
   * Rebuilds the middleware execution stack after registration changes.
   * @internal
   */
  private static generateMiddlewaresStack(): void {
    const resolved = new Set<string>();
    const seen = new Set<string>();

    for (const name of this.middlewares.keys()) {
      if (!resolved.has(name)) {
        this.resolveDependencies(name, resolved, seen);
      }
    }

    this.middlewaresStack = Array.from(resolved)
      .map((name) => this.middlewares.get(name)?.middleware)
      .filter((middleware) => typeof middleware !== "undefined");
  }
}
