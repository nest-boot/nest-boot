import type { AuthAction, AuthField, AuthSubject } from "@nest-boot/auth";

import type { MastraAuthorizePredicate } from "./mastra-authorize-predicate.type.js";

/** Metadata recorded by `@MastraAuthorize` on decorated Mastra tools, agents, and workflows. */
export type MastraAuthorizeMetadata =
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
      /** Custom authorization predicate evaluated against the current ability and discovery options. */
      predicate: MastraAuthorizePredicate;
      action?: never;
      subject?: never;
      field?: never;
    };
