import type { GraphQLSchema } from "graphql";
import type { BuildSchemaOptions } from "./build-schema-options.interface.js";

export type Enhancer = "guards" | "interceptors" | "filters";

export interface GqlModuleOptions {
  path?: string;
  useGlobalPrefix?: boolean;
  /** Restrict resolver and feature discovery to the selected Nest modules. */
  include?: Function[];
  /** Write the generated schema to this path, or use true to keep it in memory. */
  autoSchemaFile?: string | true;
  buildSchemaOptions?: BuildSchemaOptions;
  fieldResolverEnhancers?: Enhancer[];
  transformSchema?: (
    schema: GraphQLSchema,
  ) => GraphQLSchema | Promise<GraphQLSchema>;
  context?: any;
}
