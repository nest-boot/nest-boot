import type { GraphQLFieldResolver, GraphQLSchema } from "graphql";

import type { Enhancer } from "../types/enhancer.type.js";
import type { GraphQLContext } from "../types/graphql-context.type.js";
import type { GraphQLPlugin } from "../types/graphql-plugin.type.js";
import type { BuildSchemaOptions } from "./build-schema-options.interface.js";
import type { GraphiQLOptions } from "./graphi-ql-options.interface.js";

/** Code-first schema generation and GraphQL Yoga options. */
export interface GraphQLModuleOptions {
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
  fieldResolver?: GraphQLFieldResolver<unknown, unknown>;
  context?:
    | object
    | ((
        context: Pick<GraphQLContext, "req" | "res">,
      ) => object | undefined | Promise<object | undefined>);
  plugins?: GraphQLPlugin[];
  /** Limit the selections per operation after fragment expansion. */
  maxRecursiveSelections?: number | false;
  /** Include internal error details. Enabled by default outside production. */
  debug?: boolean;
  /** Enable or configure the GraphiQL editor. Enabled by default outside production. */
  graphiql?: boolean | GraphiQLOptions;
  /** Allow schema introspection queries. Enabled by default outside production. */
  introspection?: boolean;
}
