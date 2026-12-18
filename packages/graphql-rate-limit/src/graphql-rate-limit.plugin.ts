/* eslint-disable @typescript-eslint/require-await */

import {
  type ApolloServerPlugin,
  type BaseContext,
  type GraphQLRequestContext,
  type GraphQLRequestListener,
  HeaderMap,
} from "@apollo/server";
import {
  GRAPHQL_MODULE_OPTIONS,
  type GraphQLModuleOptions,
  GraphQLSchemaHost,
  GraphQLTooManyRequestsError,
  OperationArguments,
  Plugin,
  setSubscriptionExecutionHooks,
} from "@nest-boot/graphql";
import { HttpStatus, Inject } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import {
  getVariableValues,
  type GraphQLError,
  type GraphQLResolveInfo,
  OperationTypeNode,
  type VariableValues,
} from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";
import type {
  CostResponse,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";
import { calculateComplexity } from "./utils/calculate-complexity.util.js";
import { estimateFieldCost } from "./utils/estimate-field-cost.util.js";

// Apollo stops at the first response. Let application plugins reject or serve a cache hit first.
@Plugin({ order: "last" })
export class GraphQLRateLimitPlugin implements ApolloServerPlugin {
  constructor(
    private readonly storage: GraphQLRateLimitStorage,
    private readonly moduleRef: ModuleRef,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: GraphQLRateLimitOptions,
  ) {}

  async requestDidStart(): Promise<GraphQLRequestListener<BaseContext>> {
    const { schema } = this.moduleRef.get(GraphQLSchemaHost, { strict: false });
    const { maxComplexity, defaultComplexity } = this.options;
    const fields = new OperationArguments();
    let estimate: (variables: VariableValues) => number;
    let baseCost = 0;
    let deferredVariableError: GraphQLError | undefined;
    const checkLimit = (cost: number) => {
      if (cost > maxComplexity) {
        throw new GraphQLTooManyRequestsError(
          `Query is too complex: ${String(cost)}. Maximum allowed complexity: ${String(maxComplexity)}`,
        );
      }
    };
    // Queries, mutations and accepted events each own one debit and settlement.
    const createExecution = (request: GraphQLRequestContext<BaseContext>) => {
      const clientId = this.options.getId(request);
      const cost: CostResponse = {
        requestedQueryCost: baseCost,
        actualQueryCost: 0,
      };
      let measuredCost = 0;
      let closed = false;
      let pricingFailed = false;
      const hasReservation = () => cost.throttleStatus?.blocked === false;
      return {
        hasReservation,
        prepare: async (variables: VariableValues) => {
          if (fields.required) {
            if (!(await fields.prepare(request.contextValue, variables))) {
              return false;
            }
            cost.requestedQueryCost = estimate(variables);
            checkLimit(cost.requestedQueryCost);
          }
          return true;
        },
        reserve: async () => {
          cost.throttleStatus = await this.storage.reserve(
            clientId,
            cost.requestedQueryCost,
          );
          return hasReservation();
        },
        onField: (info: GraphQLResolveInfo, args: Record<string, unknown>) => {
          const effectiveArgs = fields.bind(info, args);
          const isRootMutation =
            info.operation?.operation === OperationTypeNode.MUTATION &&
            !info.path.prev;
          return (result: unknown) => {
            // Apollo does not await the completion hook for asynchronous fields.
            if (closed || pricingFailed) {
              return;
            }
            try {
              measuredCost += estimateFieldCost(
                {
                  field: info.parentType.getFields()[info.fieldName],
                  type: info.parentType,
                  args: effectiveArgs,
                  childComplexity: 0,
                  resolved: { result },
                },
                isRootMutation,
                defaultComplexity,
              );
            } catch (error) {
              pricingFailed = true;
              request.logger.error(
                `Failed to settle ${info.parentType.name}.${info.fieldName}, keeping the reservation: ${String(error)}`,
              );
            }
          };
        },
        settle: async (failed: boolean) => {
          closed = true;
          if (!hasReservation()) {
            return { cost };
          }

          const reserved = cost.requestedQueryCost;
          cost.actualQueryCost = reserved;
          if (failed || pricingFailed) {
            return { cost };
          }

          if (measuredCost > reserved) {
            request.logger.warn(
              `GraphQL cost underestimated: reserved ${String(reserved)}, measured ${String(measuredCost)}`,
            );
          } else if (measuredCost < reserved) {
            try {
              cost.throttleStatus = await this.storage.refund(
                clientId,
                reserved - measuredCost,
              );
              cost.actualQueryCost = measuredCost;
            } catch (error) {
              request.logger.error(
                `Failed to refund GraphQL cost: ${String(error)}`,
              );
            }
          }
          return { cost };
        },
      };
    };
    type Execution = ReturnType<typeof createExecution>;
    let execution: Execution | undefined;
    return {
      didResolveOperation: async (args) => {
        const { request, document, operation } = args;
        if (!operation) {
          return;
        }

        const { variableValues, errors } = getVariableValues(
          schema,
          operation.variableDefinitions ?? [],
          request.variables ?? {},
          { maxErrors: 50 },
        );
        if (errors) {
          // Apollo reports all coercion errors in execution order, without a debit.
          deferredVariableError = errors[0];
          return;
        }
        estimate = (variables) =>
          calculateComplexity(
            schema,
            document,
            operation,
            variables,
            fields,
            defaultComplexity,
          );
        baseCost = estimate(variableValues);
        checkLimit(baseCost);
        if (operation.operation === OperationTypeNode.SUBSCRIPTION) {
          // GraphQL 17 shares variables across events, but each execution owns its helpers.
          let event: Execution | undefined;
          let helpers:
            | ReturnType<GraphQLResolveInfo["getAsyncHelpers"]>
            | undefined;
          setSubscriptionExecutionHooks(args.contextValue, {
            onEvent: async (info) => {
              helpers = info.getAsyncHelpers();
              event = createExecution(args);
              if (!(await event.prepare(info.variableValues))) {
                return;
              }
              if (!(await event.reserve())) {
                throw new GraphQLTooManyRequestsError();
              }
            },
            onField: (info, original) =>
              event && helpers === info.getAsyncHelpers()
                ? event.onField(info, original)
                : false,
            onEventEnd: async (failed) => {
              const completed = event;
              event = undefined;
              return completed ? await completed.settle(failed) : {};
            },
          });
          return;
        }

        execution = createExecution(args);
        await execution.prepare(variableValues);
      },
      // Apollo runs didResolveOperation hooks in parallel. Reserve only once
      // all of them have accepted the operation.
      responseForOperation: async () => {
        if (!execution || (await execution.reserve())) {
          return null;
        }

        // Throwing from this hook would turn a normal rate limit into HTTP 500.
        const error = new GraphQLTooManyRequestsError();
        const formatted = {
          message: error.message,
          extensions: { code: error.extensions.code },
        };
        const { formatError } = this.moduleRef.get<GraphQLModuleOptions>(
          GRAPHQL_MODULE_OPTIONS,
          { strict: false },
        );
        const errors = [
          formatError ? formatError(formatted, error) : formatted,
        ];
        return {
          http: {
            status: HttpStatus.TOO_MANY_REQUESTS,
            headers: new HeaderMap(),
          },
          body: { kind: "single", singleResult: { errors } },
        };
      },
      executionDidStart: async () => {
        const current = execution;
        if (!current) {
          const error = deferredVariableError;
          return error
            ? {
                willResolveField: () => {
                  throw error;
                },
              }
            : undefined;
        }
        return {
          willResolveField: ({ args, info }) => {
            const complete = current.onField(info, args);
            return (error, result: unknown) => {
              if (error === null) {
                complete(result);
              }
            };
          },
        };
      },
      willSendResponse: async (request) => {
        const { body } = request.response;
        if (
          execution?.hasReservation() &&
          body.kind === "single" &&
          "data" in body.singleResult
        ) {
          const result = body.singleResult;
          result.extensions = {
            ...result.extensions,
            ...(await execution.settle(!!result.errors?.length)),
          };
        }
      },
    };
  }
}
