import {
  type GraphQLContext,
  type GraphQLPlugin,
  OperationArguments,
  Plugin,
  setExecutionHooks,
} from "@nest-boot/graphql";
import { Inject, Logger } from "@nestjs/common";
import {
  type ExecutionArgs,
  type ExecutionResult,
  getOperationAST,
  getVariableValues,
  GraphQLError,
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

// Run after application plugins have accepted the operation.
@Plugin({ order: "last" })
export class GraphQLRateLimitPlugin implements GraphQLPlugin {
  private readonly logger = new Logger(GraphQLRateLimitPlugin.name);
  constructor(
    private readonly storage: GraphQLRateLimitStorage,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: GraphQLRateLimitOptions,
  ) {}

  readonly onExecute: NonNullable<GraphQLPlugin["onExecute"]> = async ({
    args,
    context,
  }) => {
    const plan = this.plan(args, context);
    if (!plan) {
      return;
    }
    const current = plan.createExecution();
    await current.reserve(plan.variableValues);
    setExecutionHooks(context, { onField: current.onField });
    return {
      async onExecuteDone({ result, setResult }) {
        if (!(Symbol.asyncIterator in result)) {
          setResult(await current.settle(result));
        }
      },
    };
  };

  readonly onSubscribe: NonNullable<GraphQLPlugin["onSubscribe"]> = ({
    args,
    context,
  }) => {
    const plan = this.plan(args, context);
    if (!plan) {
      return;
    }

    let event: ReturnType<typeof plan.createExecution> | undefined;

    setExecutionHooks(context, {
      onEvent: async (info) => {
        event = plan.createExecution();
        await event.reserve(info.variableValues);
      },
      onField: (info) => event?.onField(info) ?? false,
    });
    return {
      onSubscribeResult() {
        return {
          async onNext({ result, setResult }) {
            const completed = event;
            event = undefined;
            if (completed) {
              setResult(await completed.settle(result));
            }
          },
        };
      },
    };
  };

  private plan(
    { schema, document, operationName, variableValues: input }: ExecutionArgs,
    context: GraphQLContext,
  ) {
    const operation = getOperationAST(document, operationName);
    if (!operation) {
      return;
    }
    const { variableValues, errors } = getVariableValues(
      schema,
      operation.variableDefinitions ?? [],
      input ?? {},
      { maxErrors: 50 },
    );
    if (errors) {
      return;
    }
    const { maxComplexity, defaultComplexity } = this.options;
    const fields = new OperationArguments();
    const estimate = (variables: VariableValues) =>
      calculateComplexity(
        schema,
        document,
        operation,
        variables,
        fields,
        defaultComplexity,
      );
    const checkLimit = (cost: number) => {
      if (cost > maxComplexity) {
        throw new GraphQLError(
          `Query is too complex: ${String(cost)}. Maximum allowed complexity: ${String(maxComplexity)}`,
          { extensions: { code: "TOO_MANY_REQUESTS", http: { status: 429 } } },
        );
      }
    };

    const baseCost = estimate(variableValues);
    checkLimit(baseCost);
    // Queries, mutations and accepted events each own one debit and settlement.
    const createExecution = () => {
      const clientId = this.options.getId(context);
      const cost: CostResponse = {
        requestedQueryCost: baseCost,
        actualQueryCost: 0,
      };
      let measuredCost = 0;
      let closed = false;
      let pricingFailed = false;
      const hasReservation = () => cost.throttleStatus?.blocked === false;
      return {
        reserve: async (variables: VariableValues) => {
          if (fields.required) {
            if (!(await fields.prepare(context, variables))) {
              return;
            }
            cost.requestedQueryCost = estimate(variables);
            checkLimit(cost.requestedQueryCost);
          }

          context.request.signal.throwIfAborted();
          cost.throttleStatus = await this.storage.reserve(
            clientId,
            cost.requestedQueryCost,
          );
          if (!hasReservation()) {
            throw new GraphQLError("Too Many Requests", {
              extensions: { code: "TOO_MANY_REQUESTS", http: { status: 429 } },
            });
          }
        },
        onField: (info: GraphQLResolveInfo) => {
          const isRootMutation =
            info.operation?.operation === OperationTypeNode.MUTATION &&
            !info.path.prev;
          return {
            args: fields.getPrepared(info),
            complete: (result: unknown, args: Record<string, unknown>) => {
              if (closed || pricingFailed || context.request.signal.aborted) {
                return;
              }
              try {
                measuredCost += estimateFieldCost(
                  {
                    field: info.parentType.getFields()[info.fieldName],
                    type: info.parentType,
                    args,
                    childComplexity: 0,
                    resolved: { result },
                  },
                  isRootMutation,
                  defaultComplexity,
                );
              } catch (error) {
                pricingFailed = true;
                this.logger.error(
                  `Failed to settle ${info.parentType.name}.${info.fieldName}, keeping the reservation: ${String(error)}`,
                );
              }
            },
          };
        },
        settle: async (result: ExecutionResult) => {
          closed = true;
          const settled = {
            ...result,
            extensions: { ...result.extensions, cost },
          };
          if (!hasReservation()) {
            return settled;
          }

          const reserved = cost.requestedQueryCost;
          cost.actualQueryCost = reserved;
          if (
            result.errors?.length ||
            pricingFailed ||
            context.request.signal.aborted
          ) {
            return settled;
          }

          if (measuredCost > reserved) {
            this.logger.warn(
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
              this.logger.error(
                `Failed to refund GraphQL cost: ${String(error)}`,
              );
            }
          }
          return settled;
        },
      };
    };

    return { createExecution, variableValues };
  }
}
