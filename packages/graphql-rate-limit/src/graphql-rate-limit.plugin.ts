/* eslint-disable @typescript-eslint/require-await */

import type {
  ApolloServerPlugin,
  BaseContext,
  GraphQLRequestListener,
} from "@apollo/server";
import {
  type ExpandedArgsCostInfo,
  type FieldComplexityEstimatorArgs,
  GraphQLSchemaHost,
  GraphQLTooManyRequestsError,
  RESERVE_EXPANDED_ARGS_COST,
} from "@nest-boot/graphql";
import { Plugin } from "@nestjs/apollo";
import { Inject } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import {
  type FieldNode,
  GraphQLError,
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
    const requestedFields = new Map<
      FieldNode,
      { estimate: ComplexityEstimatorArgs; cost: number }[]
    >();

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
                const cost = estimateCost(
                  field,
                  mutationSelections?.has(field.node) === true,
                );
                if (field.type === schema.getQueryType()) {
                  const entries = requestedFields.get(field.node) ?? [];
                  entries.push({ estimate: field, cost });
                  requestedFields.set(field.node, entries);
                }
                return cost;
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

        const { blocked, currentlyAvailable, maximumAvailable, restoreRate } =
          await this.storage.subPoint(args, cost.requestedQueryCost);

        cost.throttleStatus = {
          blocked,
          maximumAvailable,
          currentlyAvailable,
          restoreRate,
        };

        if (blocked) {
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

            if (info.parentType === schema.getQueryType()) {
              (info as ExpandedArgsCostInfo)[RESERVE_EXPANDED_ARGS_COST] =
                async (expanded) => {
                  let extra = 0;
                  for (const node of new Set(info.fieldNodes)) {
                    for (const entry of requestedFields.get(node) ?? []) {
                      extra +=
                        estimateCost(
                          { ...entry.estimate, args: expanded },
                          false,
                        ) - entry.cost;
                    }
                  }
                  if (extra <= 0) {
                    estimatorArgs.args = expanded;
                    return;
                  }
                  if (cost.requestedQueryCost + extra > maxComplexity) {
                    throw new GraphQLTooManyRequestsError(
                      "Expanded query exceeds maximum complexity",
                    );
                  }
                  // Include in-flight reservations when root fields execute concurrently.
                  cost.requestedQueryCost += extra;
                  try {
                    const status = await this.storage.subPoint(request, extra);
                    if (status.blocked) {
                      throw new GraphQLTooManyRequestsError();
                    }
                  } catch (error) {
                    cost.requestedQueryCost -= extra;
                    throw error;
                  }
                  estimatorArgs.args = expanded;
                };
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
          const { blocked, currentlyAvailable, maximumAvailable, restoreRate } =
            await this.storage.addPoint(
              request,
              cost.requestedQueryCost - cost.actualQueryCost,
            );

          cost.throttleStatus = {
            blocked,
            maximumAvailable,
            currentlyAvailable,
            restoreRate,
          };

          request.response.body.singleResult.extensions = {
            ...request.response.body.singleResult.extensions,
            cost,
          };
        }
      },
    };
  }
}
