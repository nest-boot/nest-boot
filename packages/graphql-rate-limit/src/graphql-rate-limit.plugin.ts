/* eslint-disable @typescript-eslint/require-await */

import {
  type ApolloServerPlugin,
  type BaseContext,
  type GraphQLRequestContext,
  type GraphQLRequestListener,
  HeaderMap,
} from "@apollo/server";
import {
  type FieldComplexityEstimatorArgs,
  GRAPHQL_MODULE_OPTIONS,
  type GraphQLModuleOptions,
  GraphQLSchemaHost,
  GraphQLTooManyRequestsError,
  OperationArguments,
  setSubscriptionExecutionHooks,
} from "@nest-boot/graphql";
import { Plugin } from "@nest-boot/graphql";
import { HttpStatus, Inject } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import {
  type FieldNode,
  getVariableValues,
  GraphQLError,
  type GraphQLResolveInfo,
  OperationTypeNode,
  TypeNameMetaFieldDef,
} from "graphql/index.js";
import {
  type ComplexityEstimator,
  type ComplexityEstimatorArgs,
  directiveEstimator,
  fieldExtensionsEstimator,
  getComplexity,
  simpleEstimator,
} from "graphql-query-complexity";

import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";
import type {
  CostResponse,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";
import { collectMutationSelections } from "./utils/collect-mutation-selections.util.js";
import { compositeFieldEstimator } from "./utils/composite-field-estimator.util.js";
import { estimateFieldCost } from "./utils/estimate-field-cost.util.js";
import { isVariableCoercionError } from "./utils/is-variable-coercion-error.util.js";
import { mutationBaseCost } from "./utils/mutation-base-cost.util.js";

@Plugin()
export class GraphQLRateLimitPlugin implements ApolloServerPlugin {
  private readonly defaultEstimator: ComplexityEstimator;

  constructor(
    private readonly storage: GraphQLRateLimitStorage,
    private readonly moduleRef: ModuleRef,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: GraphQLRateLimitOptions,
  ) {
    this.defaultEstimator = simpleEstimator({
      defaultComplexity: options.defaultComplexity,
    });
  }

  async requestDidStart(): Promise<GraphQLRequestListener<BaseContext>> {
    const { schema } = this.moduleRef.get(GraphQLSchemaHost, { strict: false });
    const { maxComplexity } = this.options;
    const estimateDirective = directiveEstimator();
    const fieldEstimators: ComplexityEstimator[] = [
      // Directive multipliers reserve capacity for the requested selection.
      (args) =>
        estimateDirective("resolved" in args ? { ...args, args: {} } : args),
      fieldExtensionsEstimator(),
    ];
    const fallbackEstimators = [compositeFieldEstimator, this.defaultEstimator];
    const estimateCost = (
      args: ComplexityEstimatorArgs & FieldComplexityEstimatorArgs,
      isRootMutation: boolean,
    ): number => {
      if (args.node.name.value === TypeNameMetaFieldDef.name) {
        return 0;
      }

      const resultCost = estimateFieldCost(fieldEstimators, args);
      return isRootMutation
        ? mutationBaseCost(args.field) + (resultCost ?? args.childComplexity)
        : (resultCost ?? estimateFieldCost(fallbackEstimators, args) ?? 0);
    };

    let baseCost = 0;
    let deferredVariableError: GraphQLError | undefined;
    const fields = new OperationArguments(schema);
    let estimate: () => number;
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
      let closed = false;
      const hasReservation = () => cost.throttleStatus?.blocked === false;
      return {
        hasReservation,
        prepare: async (variables?: GraphQLResolveInfo["variableValues"]) => {
          if (fields.required) {
            if (!variables) {
              const result = getVariableValues(
                schema,
                request.operation?.variableDefinitions ?? [],
                request.request.variables ?? {},
              );
              if (result.errors) {
                throw result.errors[0];
              }
              variables = result.coerced;
            }
            if (!(await fields.prepare(request.contextValue, variables))) {
              return false;
            }
            cost.requestedQueryCost = estimate();
            checkLimit(cost.requestedQueryCost);
          }
          return true;
        },
        reserve: async () => {
          cost.throttleStatus = await this.storage.update(
            clientId,
            cost.requestedQueryCost,
          );
          return hasReservation();
        },
        onField: (info: GraphQLResolveInfo, args: Record<string, unknown>) => {
          const estimatorArgs: ComplexityEstimatorArgs = {
            field: info.parentType.getFields()[info.fieldName],
            type: info.parentType,
            args: fields.bind(info, args),
            childComplexity: 0,
            node: info.fieldNodes[0],
          };
          const isRootMutation =
            info.operation?.operation === OperationTypeNode.MUTATION &&
            !info.path.prev;
          return (result: unknown) => {
            if (!closed) {
              cost.actualQueryCost += estimateCost(
                { ...estimatorArgs, resolved: { result } },
                isRootMutation,
              );
            }
          };
        },
        settle: async (failed: boolean) => {
          closed = true;
          if (failed) {
            cost.actualQueryCost = hasReservation()
              ? cost.requestedQueryCost
              : 0;
          } else if (cost.requestedQueryCost !== cost.actualQueryCost) {
            cost.throttleStatus = await this.storage.update(
              clientId,
              cost.actualQueryCost - cost.requestedQueryCost,
            );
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

        try {
          let query = document;
          let mutationSelections: Set<FieldNode> | undefined;
          if (operation.operation === OperationTypeNode.MUTATION) {
            const selections = collectMutationSelections(
              schema,
              document,
              operation,
              request.variables ?? {},
            );
            query = {
              ...document,
              definitions: document.definitions.map((definition) =>
                definition === operation
                  ? {
                      ...operation,
                      selectionSet: { ...operation.selectionSet, selections },
                    }
                  : definition,
              ),
            };
            mutationSelections = new Set(selections);
          }

          estimate = () =>
            getComplexity({
              schema,
              operationName: request.operationName,
              query,
              variables: request.variables,
              estimators: [
                (field) => {
                  const root = mutationSelections?.has(field.node) === true;
                  // Before execution an interface can resolve to any implementation.
                  return Math.max(
                    ...fields
                      .variants(field)
                      .map((variant) => estimateCost(variant, root)),
                  );
                },
              ],
            });
          baseCost = estimate();
        } catch (error) {
          // Let Apollo's execution pipeline coerce variables so all BAD_USER_INPUT
          // errors, their order, and HTTP status handling match unthrottled requests.
          if (isVariableCoercionError(error)) {
            deferredVariableError = error;
            return;
          }
          throw error;
        }

        checkLimit(baseCost);
        if (operation.operation === OperationTypeNode.SUBSCRIPTION) {
          // graphql-js provides a distinct variableValues object per event.
          let event: Execution | undefined;
          let variables: GraphQLResolveInfo["variableValues"] | undefined;
          setSubscriptionExecutionHooks(args.contextValue, {
            onEvent: async (info) => {
              variables = info.variableValues;
              event = createExecution(args);
              if (!(await event.prepare(info.variableValues))) {
                return;
              }
              if (!(await event.reserve())) {
                throw new GraphQLTooManyRequestsError();
              }
            },
            onField: (info, original) =>
              event && variables === info.variableValues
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
        await execution.prepare();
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
