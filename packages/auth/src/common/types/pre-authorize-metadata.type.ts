import type { AuthAction } from "./auth-action.type.js";
import type { AuthField } from "./auth-field.type.js";
import type { AuthSubject } from "./auth-subject.type.js";
import type { PreAuthorizePredicate } from "./pre-authorize-predicate.type.js";

/** Metadata recorded by `@PreAuthorize` on decorated classes and methods. */
export type PreAuthorizeMetadata =
  | {
      /** Permission action that must be allowed. */
      action: AuthAction;
      /** Static entity class or subject name to check. */
      subject: AuthSubject;
      /** Optional field name to authorize. */
      field?: AuthField;
      predicate?: never;
    }
  | {
      /** Custom authorization predicate evaluated against the current ability. */
      predicate: PreAuthorizePredicate;
      action?: never;
      subject?: never;
      field?: never;
    };
