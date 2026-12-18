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

  async update(clientId: string, points: number): Promise<CostThrottleStatus> {
    const { keyPrefix, maximumAvailable, restoreRate } = this.options;
    const status = await this.graphQLRateLimitDriver.update({
      key: `${keyPrefix}:${clientId}`,
      maximumAvailable,
      restoreRate,
      points,
    });
    return { ...status, maximumAvailable, restoreRate };
  }
}
