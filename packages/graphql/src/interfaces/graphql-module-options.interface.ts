import type { ApolloServerOptionsWithSchema } from "@apollo/server";
import type { GraphQLSchema } from "graphql";

import type { GraphiQLOptions } from "../apollo/graphiql/interfaces/graphi-ql-options.interface.js";
import type { OMITTED_APOLLO_OPTIONS } from "../graphql.constants.js";
import type { Enhancer } from "../types/enhancer.type.js";
import type { BuildSchemaOptions } from "./build-schema-options.interface.js";

/** Code-first schema generation and Apollo Server options. */
export interface GraphQLModuleOptions extends Omit<
  ApolloServerOptionsWithSchema<any>,
  (typeof OMITTED_APOLLO_OPTIONS)[number]
> {
  path?: string;
  useGlobalPrefix?: boolean;
  /** Write the generated schema to this path, or use true to keep it in memory. */
  autoSchemaFile?: string | true;
  buildSchemaOptions?: BuildSchemaOptions;
  /** Nest enhancers for nested field resolvers. Defaults to an empty list. */
  fieldResolverEnhancers?: Enhancer[];
  transformSchema?: (
    schema: GraphQLSchema,
  ) => GraphQLSchema | Promise<GraphQLSchema>;
  context?: any;

  /** Include internal error details. Defaults to ConfigService.isDebug. */
  debug?: boolean;

  /** Enable or configure the GraphiQL editor. Defaults to ConfigService.isDebug. */
  graphiql?: boolean | GraphiQLOptions;

  /** Allow schema introspection queries. Defaults to ConfigService.isDebug. */
  introspection?: boolean;
}
