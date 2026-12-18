/* eslint-disable @typescript-eslint/require-await -- Apollo plugin hooks return promises even for synchronous work. */
import type {
  ApolloServerPlugin,
  BaseContext,
  GraphQLRequestContext,
} from "@apollo/server";
import { HeaderMap } from "@apollo/server";
import {
  createSourceEventStream,
  executeSubscriptionEvent,
  type ExecutionResult,
  GraphQLError,
  type ValidatedSubscriptionArgs,
  validateSubscriptionArgs,
} from "graphql";

import type { GraphQLModuleOptions } from "../../interfaces/graphql-module-options.interface.js";
import { SUBSCRIPTION_EXECUTIONS } from "../../subscription-execution-hooks.js";
import { SubscriptionRequest } from "../subscription-request.js";

// Apollo stops at the first response. Allow application plugins to respond before
// opening the source, but never fall through to ordinary query execution.
/**
 * @param transformError Converts execution errors to client errors.
 * @param options Execution settings shared with Apollo.
 * @returns Apollo plugin that executes subscriptions.
 */
export function createSubscriptionPlugin(
  transformError: (error: Error) => GraphQLError,
  options: GraphQLModuleOptions,
): ApolloServerPlugin {
  return {
    async requestDidStart() {
      return {
        async responseForOperation({
          request,
          document,
          schema,
          contextValue,
          logger,
        }) {
          const http = request.http;
          if (!(http instanceof SubscriptionRequest)) {
            return null;
          }
          // Resolve guards and arguments before Apollo runs its response hooks.
          const args = validateSubscriptionArgs({
            schema,
            document,
            contextValue,
            operationName: request.operationName,
            variableValues: request.variables,
            options: options.executionOptions,
            hideSuggestions: options.validationOptions?.hideSuggestions,
          });
          const respond = (singleResult: ExecutionResult) => ({
            http: { headers: new HeaderMap() },
            body: { kind: "single" as const, singleResult },
          });
          if (!("schema" in args)) {
            return respond({ errors: args });
          }
          // Retain the source iterator so disconnects can interrupt a pending
          // next() and cleanup failures remain visible to the logger.
          const source = await createSourceEventStream(args);
          if (!(Symbol.asyncIterator in source)) {
            return respond(source);
          }
          http.stream = subscriptionResults(
            source[Symbol.asyncIterator](),
            args,
            transformError,
            logger,
            http,
          );
          return respond({});
        },
      };
    },
  };
}

// Forward cancellation immediately, even when next() is waiting for a source event.
// A rejected next() must end with a GraphQL error and an SSE complete frame.
/**
 * @param source Subscription event source.
 * @param args Validated subscription shared by all events.
 * @param transformError Converts execution errors to client errors.
 * @param logger Logger for unexpected execution errors.
 * @param http HTTP request associated with the stream.
 * @returns Stream of execution results for this request.
 */
function subscriptionResults(
  source: AsyncIterator<unknown>,
  args: ValidatedSubscriptionArgs,
  transformError: (error: Error) => GraphQLError,
  logger: GraphQLRequestContext<BaseContext>["logger"],
  http: SubscriptionRequest,
): AsyncIterableIterator<ExecutionResult> {
  const context = args.contextValue as BaseContext;
  const execution = SUBSCRIPTION_EXECUTIONS.get(context) ?? {};
  SUBSCRIPTION_EXECUTIONS.set(context, execution);
  const { hooks } = execution;
  const finish = (errors?: readonly GraphQLError[]) => {
    const onEnd = http.onEnd;
    http.onEnd = undefined;
    onEnd?.(errors);
  };
  let failed = false;
  return {
    async next() {
      if (failed) {
        return { done: true, value: undefined };
      }
      try {
        const event = await source.next();
        if (event.done || execution.cancelled) {
          finish();
          return { done: true, value: undefined };
        }
        const value = await executeSubscriptionEvent({
          ...args,
          rootValue: event.value,
        });
        if (!hooks) {
          return { done: false, value };
        }
        const extensions = await hooks.onEventEnd(
          Boolean(execution.cancelled) || Boolean(value.errors?.length),
        );
        return {
          done: false,
          value: {
            ...value,
            extensions: { ...value.extensions, ...extensions },
          },
        };
      } catch (error) {
        failed = true;
        const errors = [transformError(error as Error)];
        finish(errors);
        return { done: false, value: { errors } };
      }
    },
    async return() {
      execution.cancelled = true;
      finish();
      // graphql-sse does not await cancellation from the response close listener.
      try {
        await source.return?.();
      } catch (error) {
        logger.error(`Subscription cleanup failed: ${String(error)}`);
      }
      return { done: true, value: undefined };
    },
    // graphql-sse forwards cancellation only to iterators with both methods.
    async throw(error: unknown) {
      await this.return?.();
      throw error;
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}
