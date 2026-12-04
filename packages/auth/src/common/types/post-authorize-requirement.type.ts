import type { AuthAction } from "./auth-action.type.js";
import type { AuthField } from "./auth-field.type.js";
import type { AuthSubject } from "./auth-subject.type.js";
import type { PostAuthorizePredicate } from "./post-authorize-predicate.type.js";

/** Internal requirement representation used by `@PostAuthorize`. */
export type PostAuthorizeRequirement =
  | {
      /** Permission action that must be allowed on the resolved entity. */
      action: AuthAction;
      /** Static entity class or subject name used to classify the resolved result. */
      subject: AuthSubject;
      /** Optional field name to authorize. */
      field?: AuthField;
      predicate?: never;
    }
  | {
      /** Custom authorization predicate evaluated against the resolved result. */
      predicate: PostAuthorizePredicate;
      action?: never;
      subject?: never;
      field?: never;
    };
