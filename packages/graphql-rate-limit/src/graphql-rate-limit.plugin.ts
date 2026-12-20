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
  SchemaMetaFieldDef,
  TypeMetaFieldDef,
} from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";
import type {
  CostResponse,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";
import { createFieldCostCalculator } from "./utils/create-field-cost-calculator.util.js";

// Run after application plugins have accepted the operation.
@Plugin({ order: "last" })
export class GraphQLRateLimitPlugin implements GraphQLPlugin {
  private readonly logger = new Logger(GraphQLRateLimitPlugin.name);
  private readonly calculator;

  constructor(
    private readonly storage: GraphQLRateLimitStorage,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: GraphQLRateLimitOptions,
  ) {
    this.calculator = createFieldCostCalculator(options.defaultCost);
  }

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
    const { maxCost } = this.options;
    const { estimateFieldCost, measureFieldCost } = this.calculator;
    const checkLimit = (cost: number) => {
      if (cost > maxCost) {
        throw new GraphQLError(
          `Query cost exceeds the limit: ${String(cost)}. Maximum allowed cost: ${String(maxCost)}`,
          { extensions: { code: "TOO_MANY_REQUESTS", http: { status: 429 } } },
        );
      }
    };

    let baseCost = 0;
    let introspectionCost = 0;
    // Queries, mutations and accepted events each own one debit and settlement.
    const createExecution = () => {
      const clientId = this.options.getId(context);
      const cost: CostResponse = {
        requestedQueryCost: baseCost,
        actualQueryCost: 0,
      };
      let measuredCost: number | undefined = introspectionCost;
      let closed = false;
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
          return {
            complete: (result: unknown, args: Record<string, unknown>) => {
              if (
                closed ||
                measuredCost === undefined ||
                context.request.signal.aborted
              ) {
                return;
              }
              try {
                const points = measureFieldCost(
                  {
                    field: info.parentType.getFields()[info.fieldName],
                    args,
                    result,
                  },
                  !info.path.prev &&
                    info.operation.operation === OperationTypeNode.MUTATION,
                );
                measuredCost =
                  points === undefined ? undefined : measuredCost + points;
              } catch (error) {
                measuredCost = undefined;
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
            measuredCost === undefined ||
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
      estimateField(input, rootMutation) {
        const points = estimateFieldCost(input, rootMutation);
        // GraphQL executes introspection outside resolver hooks. Its selection
        // is fixed on the initial pass, even if other fields prepare arguments.
        if (
          !current &&
          (input.field === SchemaMetaFieldDef ||
            input.field === TypeMetaFieldDef)
        ) {
          introspectionCost += points;
        }
        return points;
      },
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
