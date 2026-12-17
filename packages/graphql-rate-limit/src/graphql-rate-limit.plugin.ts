/* eslint-disable @typescript-eslint/require-await */

import type {
  ApolloServerPlugin,
  BaseContext,
  GraphQLRequestContext,
  GraphQLRequestListener,
} from "@apollo/server";
import {
  type FieldComplexityEstimatorArgs,
  GraphQLSchemaHost,
  GraphQLTooManyRequestsError,
  PREPARED_ARGS_EXTENSION,
  setFieldCostReservationHandler,
  setSubscriptionExecutionHooks,
} from "@nest-boot/graphql";
import { Plugin } from "@nest-boot/graphql";
import { Inject } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import {
  type FieldNode,
  GraphQLError,
  type GraphQLResolveInfo,
  isInterfaceType,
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

    const cost: CostResponse = {
      requestedQueryCost: 0,
      actualQueryCost: 0,
    };
    let deferredVariableError: GraphQLError | undefined;
    let reserved = false;
    const childCosts = new Map<FieldNode | string, number>();

    const prepareReservation = (
      request: GraphQLRequestContext<BaseContext>,
      info: GraphQLResolveInfo,
      args: Record<string, unknown>,
      budget: CostResponse,
    ) => {
      const parentTypeFields = info.parentType.getFields();
      const field = parentTypeFields[info.fieldName];
      const isRootMutation =
        info.operation?.operation === OperationTypeNode.MUTATION &&
        info.path?.prev === undefined;

      const estimatorArgs: ComplexityEstimatorArgs = {
        childComplexity: 0,
        args,
        field,
        node: info.fieldNodes[0],
        type: info.parentType,
      };

      const reserve = async (expanded: Record<string, unknown>) => {
        // Reprice this invocation once, even when several selections merge or
        // the same fragment executes for multiple parents.
        const childComplexity = isRootMutation
          ? (childCosts.get(String(info.path.key)) ?? 0)
          : [...new Set(info.fieldNodes)].reduce(
              (sum, node) => sum + (childCosts.get(node) ?? 0),
              0,
            );
        const estimate = { ...estimatorArgs, childComplexity };
        const extra =
          estimateCost({ ...estimate, args: expanded }, isRootMutation) -
          estimateCost(estimate, isRootMutation);
        if (extra <= 0) {
          estimatorArgs.args = expanded;
          return;
        }
        if (budget.requestedQueryCost + extra > maxComplexity) {
          throw new GraphQLTooManyRequestsError(
            "Expanded query exceeds maximum complexity",
          );
        }
        // Include in-flight reservations when sibling fields execute concurrently.
        budget.requestedQueryCost += extra;
        try {
          budget.throttleStatus = await this.storage.subPoint(request, extra);
          if (budget.throttleStatus.blocked) {
            throw new GraphQLTooManyRequestsError();
          }
          if (info.operation?.operation === OperationTypeNode.SUBSCRIPTION) {
            budget.actualQueryCost += extra;
          }
        } catch (error) {
          budget.requestedQueryCost -= extra;
          throw error;
        }
        estimatorArgs.args = expanded;
      };
      return { estimatorArgs, isRootMutation, reserve };
    };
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

          cost.requestedQueryCost = getComplexity({
            schema,
            operationName: request.operationName,
            query,
            variables: request.variables,
            estimators: [
              (field) => {
                const isRootMutation =
                  mutationSelections?.has(field.node) === true;
                // The same fragment node can be visited under several response paths.
                // A concrete implementor may prepare arguments on an interface field.
                if (
                  field.field.extensions[PREPARED_ARGS_EXTENSION] ||
                  isInterfaceType(field.type)
                ) {
                  // Root mutations are collected into new AST nodes by response key.
                  const key = isRootMutation
                    ? (field.node.alias?.value ?? field.node.name.value)
                    : field.node;
                  childCosts.set(key, field.childComplexity);
                }
                return estimateCost(field, isRootMutation);
              },
            ],
          });
        } catch (error) {
          // Let Apollo's execution pipeline coerce variables so all BAD_USER_INPUT
          // errors, their order, and HTTP status handling match unthrottled requests.
          if (isVariableCoercionError(error)) {
            deferredVariableError = error;
            return;
          }
          throw error;
        }

        if (cost.requestedQueryCost > maxComplexity) {
          throw new GraphQLTooManyRequestsError(
            `Query is too complex: ${String(cost.requestedQueryCost)}. Maximum allowed complexity: ${String(maxComplexity)}`,
          );
        }

        if (operation.operation === OperationTypeNode.SUBSCRIPTION) {
          const base = cost.requestedQueryCost;
          // graphql-js creates one variableValues object per execution. A non-null
          // error can finish that execution while sibling transforms are still running.
          let event:
            | {
                variables: GraphQLResolveInfo["variableValues"];
                cost: CostResponse;
                pending: Promise<void>[];
              }
            | undefined;
          setSubscriptionExecutionHooks(args.contextValue, {
            onEvent: async (info) => {
              const budget: CostResponse = {
                requestedQueryCost: base,
                actualQueryCost: 0,
              };
              event = {
                variables: info.variableValues,
                cost: budget,
                pending: [],
              };
              budget.throttleStatus = await this.storage.subPoint(args, base);
              if (budget.throttleStatus.blocked) {
                throw new GraphQLTooManyRequestsError();
              }
              budget.actualQueryCost = base;
            },
            onArgsPrepared: async (info, original, expanded) => {
              const current = event;
              if (current?.variables !== info.variableValues) {
                return false;
              }
              const reservation = prepareReservation(
                args,
                info,
                original,
                current.cost,
              ).reserve(expanded);
              current.pending.push(reservation);
              await reservation;
              return current === event;
            },
            onEventEnd: async () => {
              const completed = event;
              event = undefined;
              if (!completed) {
                return {};
              }
              await Promise.allSettled(completed.pending);
              return { cost: completed.cost };
            },
          });
          return;
        }

        cost.throttleStatus = await this.storage.subPoint(
          args,
          cost.requestedQueryCost,
        );

        if (cost.throttleStatus.blocked) {
          throw new GraphQLTooManyRequestsError();
        }

        reserved = true;
      },
      executionDidStart: async (request) => {
        if (!reserved) {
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
            const { estimatorArgs, isRootMutation, reserve } =
              prepareReservation(request, info, args, cost);
            if (estimatorArgs.field?.extensions[PREPARED_ARGS_EXTENSION]) {
              setFieldCostReservationHandler(info, reserve);
            }
            return (error, result: unknown) => {
              if (error === null) {
                cost.actualQueryCost += estimateCost(
                  {
                    ...estimatorArgs,
                    resolved: { result },
                  },
                  isRootMutation,
                );
              }
            };
          },
        };
      },
      willSendResponse: async (request): Promise<void> => {
        if (
          reserved &&
          request.response.body.kind === "single" &&
          "data" in request.response.body.singleResult
        ) {
          cost.throttleStatus = await this.storage.addPoint(
            request,
            cost.requestedQueryCost - cost.actualQueryCost,
          );

          request.response.body.singleResult.extensions = {
            ...request.response.body.singleResult.extensions,
            cost,
          };
        }
      },
    };
  }
}
