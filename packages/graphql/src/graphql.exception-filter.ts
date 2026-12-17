import {
  type ArgumentsHost,
  Catch,
  type ContextType,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Optional,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { GraphQLError } from "graphql";

import { GqlExceptionFilter } from "#engine/graphql/index.js";

import { MODULE_OPTIONS_TOKEN } from "./graphql.constants.js";
import type { GraphQLModuleOptions } from "./types/graphql-module-options.type.js";
import { getExceptionMessage } from "./utils/get-exception-message.util.js";
import { getValidationErrors } from "./utils/get-validation-errors.util.js";

/**
 * Global exception filter for GraphQL and HTTP contexts.
 *
 * Catches all exceptions and converts them to appropriate GraphQL errors
 * or delegates to the base HTTP exception filter. In production, internal
 * error details are hidden from the response.
 */
@Catch()
export class GraphQLExceptionFilter
  extends BaseExceptionFilter
  implements GqlExceptionFilter
{
  /** Whether to include debug information (stack traces, error details) in responses. */
  private readonly debug: boolean;

  /**
   * Creates a new GraphQLExceptionFilter instance.
   * @param logger - NestJS logger for logging exceptions
   * @param options - Resolved GraphQL module options
   */
  constructor(
    private readonly logger: Logger,
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options?: GraphQLModuleOptions | null,
  ) {
    super();
    this.debug = options?.debug ?? true;
  }

  /**
   * Catches and handles exceptions from both GraphQL and HTTP contexts.
   * @param error - The caught exception
   * @param host - The execution context arguments
   * @returns A GraphQL error for GraphQL contexts, or delegates to HTTP handler
   */
  catch(error: Error, host: ArgumentsHost) {
    if (host.getType<ContextType | "graphql">() === "graphql") {
      const graphqlError = this.transform(error);
      this.logger.error(graphqlError.message, { err: graphqlError });
      return graphqlError;
    } else {
      this.logger.error(error.message, { err: error });
      super.catch(error, host);
    }
  }

  /**
   * Transforms a generic error into a GraphQL error.
   * @param error - The original error
   * @returns A standardized GraphQL error with appropriate extensions
   */
  transform(error: Error): GraphQLError {
    if (error instanceof GraphQLError) {
      return error;
    }

    if (error instanceof HttpException) {
      const status = error.getStatus();
      const response: unknown = error.getResponse();
      const message = getExceptionMessage(response);
      const validationErrors =
        status === 400 ? getValidationErrors(response) : undefined;

      return new GraphQLError(
        this.debug || status !== 500 ? message : "Internal server error",
        {
          extensions: {
            code: validationErrors
              ? "BAD_USER_INPUT"
              : (error.errorCode ?? HttpStatus[status]),
            ...(validationErrors ? { validationErrors } : {}),
            ...(this.debug ? { stack: error.stack } : {}),
          },
        },
      );
    }

    return new GraphQLError(
      this.debug ? error.message : "Internal server error",
      {
        extensions: {
          code: "INTERNAL_SERVER_ERROR",
          ...(this.debug ? { stack: error.stack } : {}),
        },
      },
    );
  }
}
