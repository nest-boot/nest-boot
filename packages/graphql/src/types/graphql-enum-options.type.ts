import type { GraphQLEnumValueConfigMap } from "graphql";

interface EnumOptions {
  /** The reference returned by `@Field`, `@Args` or a resolver type function. */
  type: object;
  name: string;
  description?: string;
  directives?: string[];
}

export type GraphQLEnumOptions = EnumOptions &
  (
    | {
        /** Per-member documentation for a TypeScript enum. */
        valuesMap?: Record<
          string,
          {
            description?: string;
            deprecationReason?: string;
            directives?: string[];
          }
        >;
        values?: never;
      }
    | {
        /** Members contributed by this feature. Each schema merges contributions for the same type reference. */
        values: GraphQLEnumValueConfigMap;
        valuesMap?: never;
      }
  );
