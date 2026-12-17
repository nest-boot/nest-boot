import type { FactoryProvider, ModuleMetadata } from "@nestjs/common";
import type { GraphQLEnumValueConfigMap } from "graphql";

interface EnumOptions {
  /** The reference returned by @Field, @Args or a resolver type function. */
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
        /** GraphQL values supplied by this application for a shared reference. */
        values: GraphQLEnumValueConfigMap;
        valuesMap?: never;
      }
  );

export interface GraphQLFeatureOptions {
  /** Additional schema types, including implementations of interfaces and types referenced by name. */
  types?: readonly (object | symbol)[];
  /** Enum definitions used by fields. Add the reference to types to expose it unconditionally. */
  enums?: readonly GraphQLEnumOptions[];
}

export interface GraphQLFeatureAsyncOptions extends Pick<
  ModuleMetadata,
  "imports"
> {
  inject?: FactoryProvider["inject"];
  useFactory: (
    ...args: any[]
  ) => GraphQLFeatureOptions | Promise<GraphQLFeatureOptions>;
}
