import type { RequestContextOptions } from "../interfaces/request-context-options.interface.js";
import type { RequestContext } from "../request-context.js";

/**
 * Options for creating a new RequestContext instance.
 *
 * `type` is required when creating a root context. When `parent` is provided,
 * `id` and `type` inherit from the parent unless explicitly overridden.
 */
export type RequestContextCreateOptions = RequestContextOptions &
  (
    | {
        /** Parent context to inherit values, aliases, and Nest provider lookup from. */
        parent: RequestContext;

        /** Application-level lifecycle category; inherits from `parent` when omitted. */
        type?: string;
      }
    | {
        /** Optional parent context to inherit from. */
        parent?: RequestContext;

        /** Application-level lifecycle category (e.g. `"http"`, `"queue"`, `"job"`). */
        type: string;
      }
  );
