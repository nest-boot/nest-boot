import type { Abstract } from "@nestjs/common";

import type { ListSize } from "../interfaces/list-size.interface.js";
import type { GqlTypeReference } from "./gql-type-reference.type.js";

type ScalarConstructor =
  | StringConstructor
  | NumberConstructor
  | BooleanConstructor
  | DateConstructor;

/** List sizing options for the type reference returned by a decorator callback. */
export type ListSizeFor<T> =
  // Mapped types copy runtime metadata without a concrete output reference.
  GqlTypeReference extends T
    ? ListSize
    : T extends readonly unknown[]
      ? ListSize & { sizedFields?: never }
      : T extends ScalarConstructor
        ? never
        : T extends Abstract<object>
          ? ListSize & { sizedFields: readonly [string, ...string[]] }
          : never;
