import type { Abstract } from "@nestjs/common";

import type { Complexity } from "../decorators/complexity.decorator.js";

/**
 * Interface defining options that can be passed to `@ObjectType()` decorator
 */
export interface ObjectTypeOptions<Result = unknown> {
  /** Default cost of fields returning one instance of this object type. */
  complexity?: Complexity<Result>;
  /**
   * Description of the object type.
   */
  description?: string;
  /**
   * If `true`, type will not be registered in the schema.
   */
  isAbstract?: boolean;
  /**
   * Interfaces implemented by this object type.
   */
  implements?:
    | Abstract<object>
    | Abstract<object>[]
    | (() => Abstract<object> | Abstract<object>[]);
  /**
   * If `true`, direct descendant classes will inherit the parent's description if own description is not set.
   * Also works on classes marked with `isAbstract: true`.
   */
  inheritDescription?: boolean;
}
