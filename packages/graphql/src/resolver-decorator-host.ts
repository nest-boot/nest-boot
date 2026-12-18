import { Injectable, Logger } from "@nestjs/common";

import type { GqlRequestEndHookContext } from "./interfaces/gql-request-end-hook-context.interface.js";
import type { GqlRequestStartHookContext } from "./interfaces/gql-request-start-hook-context.interface.js";
import type { GqlRequestEndHook } from "./types/gql-request-end-hook.type.js";
import type { GqlRequestStartHook } from "./types/gql-request-start-hook.type.js";

type ResolverCallback = (...args: unknown[]) => unknown;

type ResolverDecorator = (handler: ResolverCallback) => ResolverCallback;

@Injectable()
export class ResolverDecoratorHost {
  private readonly logger = new Logger(ResolverDecoratorHost.name);
  private decorator?: ResolverDecorator;
  private onRequestStartHook: GqlRequestStartHook;
  private onRequestEndHook: GqlRequestEndHook;

  setDecorator(decorator: ResolverDecorator): void {
    this.decorator = decorator;
  }

  getDecorator(): ResolverDecorator | undefined {
    return this.decorator;
  }

  decorate(target: ResolverCallback): ResolverCallback {
    if (!this.decorator) {
      return target;
    }

    return this.decorator(target);
  }

  /**
   * Registers a hook that is called right before a GraphQL operation
   * starts being processed. Whatever it returns is passed back to the
   * "request end" hook through the `state` property.
   * @param hook Lifecycle hook to register.
   */
  setOnRequestStartHook(hook: GqlRequestStartHook): void {
    this.onRequestStartHook = hook;
  }

  getOnRequestStartHook(): GqlRequestStartHook {
    return this.onRequestStartHook;
  }

  /**
   * Registers a hook that is called once a GraphQL operation has been
   * fully processed (right before the response is sent back to the client).
   * @param hook Lifecycle hook to register.
   */
  setOnRequestEndHook(hook: GqlRequestEndHook): void {
    this.onRequestEndHook = hook;
  }

  getOnRequestEndHook(): GqlRequestEndHook {
    return this.onRequestEndHook;
  }

  /**
   * Indicates whether any of the request lifecycle hooks has been registered.
   * @returns Whether any request lifecycle hook is registered.
   */
  hasRequestHooks(): boolean {
    return !!(this.onRequestStartHook || this.onRequestEndHook);
  }

  /**
   * Calls the "request start" hook and returns what it returns: the promise
   * of an async hook is returned as is, for the caller to await.
   * @param context Operation context.
   * @returns State to pass to the matching end hook.
   */
  onRequestStart(context: GqlRequestStartHookContext): unknown {
    const result = this.onRequestStartHook?.(context);
    if (result instanceof Promise) {
      result.catch((error: unknown) => {
        this.logHookError("start", error);
      });
    }
    return result;
  }

  /**
   * Reports instrumentation failures without changing a completed operation.
   * @param context Operation context.
   * @returns Completion of the end hook.
   */
  async onRequestEnd(context: GqlRequestEndHookContext): Promise<void> {
    try {
      await this.onRequestEndHook?.(context);
    } catch (error) {
      this.logHookError("end", error);
    }
  }

  private logHookError(hook: "start" | "end", error: unknown) {
    this.logger.error(
      `The "request ${hook}" hook failed.`,
      error instanceof Error ? error.stack : String(error),
    );
  }
}
