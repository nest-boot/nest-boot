import type { RequestContextOptions } from "../interfaces/request-context-options.interface.js";
import type { RequestContext } from "../request-context.js";

/**
 * Options for running a callback within a RequestContext via `RequestContext.run()`.
 *
 * - `parent: undefined` (default): inherits from the active context if one exists;
 *   otherwise creates a new root context (requiring `type`) and runs middleware from the supplied module reference.
 * - `parent: null`: detaches from any active context, creates a new root context
 *   (requiring `type`), and reuses the active application unless a module reference is supplied.
 * - `parent: RequestContext`: creates a child context under the specified parent
 *   (allowing `id` and `type` overrides) and skips registered middlewares.
 */
export type RequestContextRunOptions = RequestContextOptions &
  (
    | {
        /** Explicit parent context; omit to inherit from the active context when available. */
        parent?: RequestContext;

        /** Lifecycle category override; required when no parent context is active. */
        type?: string;
      }
    | {
        /** Pass `null` to detach into a fresh root context, a `RequestContext`, or omit. */
        parent?: RequestContext | null;

        /** Application-level lifecycle category; required for root contexts. */
        type: string;
      }
  );
