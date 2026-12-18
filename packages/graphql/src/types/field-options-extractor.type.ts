import type { FieldOptions } from "./field-options.type.js";
import type { GqlTypeReference } from "./gql-type-reference.type.js";

export type FieldOptionsExtractor<T> = T extends [GqlTypeReference<infer P>]
  ? FieldOptions<P[]>
  : T extends GqlTypeReference<infer P>
    ? FieldOptions<P>
    : never;
