import {
  type GraphQLContext,
  type GraphQLPlugin,
  Plugin,
  setExecutionHooks,
} from "@nest-boot/graphql";
import { Inject, Logger } from "@nestjs/common";
import {
  type ExecutionResult,
  GraphQLError,
  type GraphQLResolveInfo,
  OperationTypeNode,
} from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";
import type {
  CostResponse,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";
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

  readonly onExecute: NonNullable<GraphQLPlugin["onExecute"]> = ({
    context,
  }) => {
    const settle = this.track(context, false);
    return {
      async onExecuteDone({ result, setResult }) {
        if (!(Symbol.asyncIterator in result)) {
          setResult(await settle(result));
        }
      },
    };
  };

  readonly onSubscribe: NonNullable<GraphQLPlugin["onSubscribe"]> = ({
    context,
  }) => {
    const settle = this.track(context, true);
    return {
      onSubscribeResult() {
        return {
          async onNext({ result, setResult }) {
            setResult(await settle(result));
          },
        };
      },
    };
  };

  private track(context: GraphQLContext, subscription: boolean) {
    const { maxComplexity, defaultComplexity } = this.options;
    const checkLimit = (cost: number) => {
      if (cost > maxComplexity) {
        throw new GraphQLError(
          `Query is too complex: ${String(cost)}. Maximum allowed complexity: ${String(maxComplexity)}`,
          { extensions: { code: "TOO_MANY_REQUESTS", http: { status: 429 } } },
        );
      }
    };

    let baseCost = 0;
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
        reserve: async (requested: number) => {
          cost.requestedQueryCost = requested;
          checkLimit(requested);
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

    let current: ReturnType<typeof createExecution> | undefined;
    setExecutionHooks(context, {
      estimateField: (input, rootMutation) =>
        estimateFieldCost(input, rootMutation, defaultComplexity),
      onPlan(cost) {
        checkLimit(cost);
        baseCost = cost;
        if (!subscription) {
          current = createExecution();
        }
      },
      onEvent: subscription
        ? () => {
            current = createExecution();
          }
        : undefined,
      async onPrepared(cost) {
        await current?.reserve(cost);
      },
      onField: (info) => current?.onField(info) ?? false,
    });
    return async (result: ExecutionResult) => {
      const completed = current;
      current = undefined;
      return completed ? await completed.settle(result) : result;
    };
  }
}
