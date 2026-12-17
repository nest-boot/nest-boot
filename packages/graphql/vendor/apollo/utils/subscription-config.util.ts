import {
  ApolloServerErrorCode,
  ApolloServerValidationErrorCode,
} from "@apollo/server/errors";
import {
  DocumentNode,
  GraphQLError,
  GraphQLFormattedError,
  GraphQLSchema,
  specifiedRules,
  validate,
  ValidationContext,
  ValidationRule,
} from "graphql";
import type { GraphQLWsSubscriptionsConfig } from "../../graphql/index.js";
import type { ApolloDriverConfig } from "../interfaces/index.js";

/**
 * The "graphql-ws" configuration, plus the graphql-ws server options it does
 * not declare but that are forwarded to graphql-ws all the same.
 */
type GraphQLWsServerConfig = GraphQLWsSubscriptionsConfig & {
  isProd?: boolean;
  validate?: (
    schema: GraphQLSchema,
    document: DocumentNode,
  ) => ReadonlyArray<GraphQLError>;
  onError?: (
    ctx: any,
    id: string,
    payload: any,
    errors: readonly GraphQLError[],
  ) =>
    | Promise<readonly GraphQLFormattedError[] | void>
    | readonly GraphQLFormattedError[]
    | void;
};

/**
 * The validation rule Apollo Server adds when introspection is disabled (it
 * does not export its own): refuses the "__schema" and "__type" fields with
 * the same error, so that clients read the same refusal over both transports.
 */
const NoIntrospection: ValidationRule = (context: ValidationContext) => ({
  Field(node) {
    if (node.name.value === "__schema" || node.name.value === "__type") {
      context.reportError(
        new GraphQLError(
          "GraphQL introspection is not allowed by Apollo Server, but the query contained __schema or __type. To enable introspection, pass introspection: true to ApolloServer in production",
          {
            nodes: [node],
            extensions: {
              validationErrorCode:
                ApolloServerValidationErrorCode.INTROSPECTION_DISABLED,
            },
          },
        ),
      );
    }
  },
});

/** Apply Apollo's validation and error settings to operations served by graphql-ws. */
export function createSubscriptionConfig(
  options: ApolloDriverConfig,
  config: GraphQLWsServerConfig,
): GraphQLWsSubscriptionsConfig {
  const production = (options.nodeEnv ?? process.env.NODE_ENV) === "production";
  return {
    ...(production && { isProd: true }),
    ...config,
    ...createGraphQLWsValidation(
      options.introspection ?? !production,
      options.validationRules,
      config,
    ),
    ...createGraphQLWsErrorFormatting(options.formatError, config),
  } as GraphQLWsSubscriptionsConfig;
}

function createGraphQLWsValidation(
  introspectionEnabled: boolean,
  validationRules: ApolloDriverConfig["validationRules"],
  config: GraphQLWsServerConfig,
): GraphQLWsServerConfig {
  const introspectionRules = introspectionEnabled ? [] : [NoIntrospection];
  // A custom "validate" replaces the "validationRules", but never lets
  // introspection through when it is disabled
  const rules = [
    ...introspectionRules,
    ...(config.validate ? [] : (validationRules ?? [])),
  ];
  if (!rules.length) {
    return {};
  }
  const { onSubscribe, validate: customValidate } = config;
  return {
    // Used by graphql-ws for the operations it builds itself
    validate: customValidate
      ? (schema, document) => {
          const errors = customValidate(schema, document);
          return errors.length > 0
            ? errors
            : validate(schema, document, introspectionRules);
        }
      : (schema, document) =>
          validate(schema, document, [...specifiedRules, ...rules]),
    // A hook that builds the execution arguments itself skips "validate"
    ...(onSubscribe && {
      onSubscribe: async (...args) => {
        const result = await onSubscribe(...args);
        if (!result || !("document" in result)) {
          return result;
        }
        const errors = validate(result.schema, result.document, rules);
        return errors.length > 0 ? errors : result;
      },
    }),
  };
}

function createGraphQLWsErrorFormatting(
  formatError: ApolloDriverConfig["formatError"],
  config: GraphQLWsServerConfig,
): GraphQLWsServerConfig {
  if (!formatError) {
    return {};
  }
  // Mirrors Apollo Server, which defaults the "code" of every error before
  // handing it to "formatError" (and masks errors thrown by it)
  const formatErrors = (
    errors: readonly GraphQLError[],
    getDefaultCode: (error: GraphQLError) => string,
  ) =>
    errors.map((error) => {
      const formattedError = error.toJSON();
      try {
        return formatError(
          {
            ...formattedError,
            extensions: {
              ...formattedError.extensions,
              code: formattedError.extensions?.code ?? getDefaultCode(error),
            },
          },
          toResolverErrorShape(error),
        );
      } catch {
        return {
          message: "Internal server error",
          extensions: { code: ApolloServerErrorCode.INTERNAL_SERVER_ERROR },
        };
      }
    });

  const { onNext, onError } = config;
  return {
    onNext: async (ctx, id, payload, args, result) => {
      const maybeResult = await onNext?.(ctx, id, payload, args, result);
      if (maybeResult || !result.errors) {
        return maybeResult;
      }
      return {
        ...result,
        errors: formatErrors(
          result.errors,
          () => ApolloServerErrorCode.INTERNAL_SERVER_ERROR,
        ),
      };
    },
    onError: async (ctx, id, payload, errors) => {
      const maybeErrors = await onError?.(ctx, id, payload, errors);
      if (maybeErrors) {
        return maybeErrors;
      }
      // Errors raised before execution (e.g. by validation) have no
      // original error, unlike those thrown by a subscription's iterator
      return formatErrors(errors, (error) =>
        error.originalError
          ? ApolloServerErrorCode.INTERNAL_SERVER_ERROR
          : ApolloServerErrorCode.GRAPHQL_VALIDATION_FAILED,
      );
    },
  };
}

/**
 * graphql-ws wraps what a subscription's iterator throws in an error that
 * has the original error but neither path nor nodes, which Apollo Server's
 * "unwrapResolverError()" leaves wrapped: "formatError" would not recognize
 * an error it does recognize when a resolver throws it. Only the error
 * handed to "formatError" gets the (empty) path, not the one that is sent.
 */
function toResolverErrorShape(error: GraphQLError): GraphQLError {
  const originalError = error.originalError;
  if (!originalError || error.path || error.nodes) {
    return error;
  }
  return new GraphQLError(error.message, {
    path: [],
    originalError,
    extensions: error.extensions,
  });
}
