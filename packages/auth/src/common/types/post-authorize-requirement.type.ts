import type { AuthAction } from "./auth-action.type.js";
import type { PostAuthorizePredicate } from "./post-authorize-predicate.type.js";

/** Internal requirement representation used by `@PostAuthorize`. */
export type PostAuthorizeRequirement =
  | {
      /** Permission action that must be allowed on the resolved entity. */
      action: AuthAction;
      predicate?: never;
    }
  | {
      /** Custom authorization predicate evaluated against the resolved result. */
      predicate: PostAuthorizePredicate;
      action?: never;
    };
