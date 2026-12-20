import { Inject, Injectable } from "@nestjs/common";

import { GraphQLRateLimitDriver } from "./drivers/index.js";
import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import type {
  CostThrottleStatus,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";

@Injectable()
export class GraphQLRateLimitStorage {
  constructor(
    private readonly graphQLRateLimitDriver: GraphQLRateLimitDriver,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: GraphQLRateLimitOptions,
  ) {}

  reserve(clientId: string, points: number): Promise<CostThrottleStatus> {
    return this.adjust(clientId, points, "reserve");
  }

  refund(clientId: string, points: number): Promise<CostThrottleStatus> {
    return this.adjust(clientId, points, "refund");
  }

  private async adjust(
    clientId: string,
    points: number,
    operation: "reserve" | "refund",
  ): Promise<CostThrottleStatus> {
    if (!Number.isSafeInteger(points) || points < 0) {
      throw new RangeError(
        "Rate limit points must be non-negative safe integers.",
      );
    }

    const { keyPrefix, maximumAvailable, restoreRate } = this.options;
    const status = await this.graphQLRateLimitDriver.adjust({
      key: `${keyPrefix}:${clientId}`,
      maximumAvailable,
      restoreRate,
      points: operation === "reserve" ? -points : points,
    });
    return { ...status, maximumAvailable, restoreRate };
  }
}
