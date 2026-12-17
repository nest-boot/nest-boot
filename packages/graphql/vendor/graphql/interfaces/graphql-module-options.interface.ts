import type { ApolloServerOptionsWithSchema } from "@apollo/server";
import type { GraphQLSchema } from "graphql";
import type { GraphiQLOptions } from "../../apollo/graphiql/interfaces/graphiql-options.interface.js";
import type { SubscriptionConfig } from "../services/gql-subscription.service.js";
import type { BuildSchemaOptions } from "./build-schema-options.interface.js";

export type Enhancer = "guards" | "interceptors" | "filters";

/** Code-first schema generation and Apollo Server options. */
export interface GraphQLModuleOptions extends Omit<
  ApolloServerOptionsWithSchema<any>,
  "typeDefs" | "schema" | "resolvers" | "gateway"
> {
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

  /** Include internal error details. Defaults to true outside production. */
  debug?: boolean;

  /**
   * Subscriptions configuration.
   *
   * The graphql-ws server executes every operation it receives (queries and
   * mutations too, not only subscriptions) outside of Apollo Server. Guards,
   * interceptors, pipes and filters run as they do over HTTP, and so do the
   * `introspection` (with its production default), `validationRules` and
   * `formatError` options, but Apollo Server plugins (the `plugins` option
   * and `@Plugin()` providers) and Apollo Server's other request settings
   * (e.g. `maxRecursiveSelections`) do not. Don't rely on a plugin for checks
   * that WebSocket clients must not get around.
   *
   * An error thrown outside of execution (e.g. by `context` or by a
   * graphql-ws hook) closes the socket with the code 4500. Its message is
   * the close reason unless the environment (`nodeEnv`, else `NODE_ENV`) is
   * production; then the reason is "Internal server error".
   */
  subscriptions?: SubscriptionConfig;

  /**
   * GraphiQL options, or a boolean to enable GraphiQL with default options.
   * Enabled by default.
   */
  graphiql?: boolean | GraphiQLOptions;

  /**
   * Map Nest HTTP exceptions to Apollo errors in the response formatter.
   * @default true
   */
  autoTransformHttpErrors?: boolean;

  /**
   * Controls whether the Apollo Server plugin that preserves HTTP status codes
   * for execution errors is injected. When enabled, execution errors (errors that
   * occur during resolver execution) will have their HTTP status reset to 200,
   * ensuring the response maintains a stable {data, errors} shape. When disabled,
   * HTTP status codes from extensions.http.status will be preserved in the response.
   *
   * This flag is independent of autoTransformHttpErrors and provides granular
   * control over HTTP status handling for high-throughput APIs that need to
   * distinguish between execution errors and request-level errors.
   * @default true
   * @see https://github.com/nestjs/graphql/issues/3997
   */
  preserveHttpStatusForExecutionErrors?: boolean;
}
