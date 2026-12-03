import {
  HealthCheckRegistry,
  type HealthIndicatorResult,
  HealthIndicatorService,
} from "@nest-boot/health-check";
import { Injectable, type OnModuleInit, Optional } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Redis } from "ioredis";

/** Checks the existing Redis connection and registers it when health checks are enabled. */
@Injectable()
export class RedisHealthIndicator implements OnModuleInit {
  private readonly healthIndicator = new HealthIndicatorService();
  private pendingPing?: Promise<string>;

  /**
   * Creates a Redis health indicator without opening another connection.
   * @param redis - The client provided by RedisModule
   * @param healthCheckRegistry - Optional application health check registry
   * @param moduleRef - Optional Nest module reference for non-global registry lookup
   */
  constructor(
    private readonly redis: Redis,
    @Optional() private readonly healthCheckRegistry?: HealthCheckRegistry,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  /** Registers a Redis check when HealthCheckModule is present and enabled. */
  onModuleInit(): void {
    const registry = this.resolveRegistry();
    if (!registry?.enabled) {
      return;
    }
    registry.register(() => this.pingCheck());
  }

  private resolveRegistry(): HealthCheckRegistry | undefined {
    if (this.healthCheckRegistry) {
      return this.healthCheckRegistry;
    }
    try {
      return this.moduleRef?.get(HealthCheckRegistry, { strict: false });
    } catch {
      return undefined;
    }
  }

  /**
   * Checks Redis readiness and executes PING within the timeout.
   * @param key - Indicator key, defaults to redis
   * @param timeout - Maximum check duration in milliseconds, defaults to 1000
   * @returns An up or down result suitable for HealthCheckRegistry
   */
  async pingCheck(
    key = "redis",
    timeout = 1000,
  ): Promise<HealthIndicatorResult> {
    return await this.healthIndicator
      .check(key)
      .attempt(async () => {
        if (this.redis.status !== "ready") {
          throw new Error("Redis connection is not ready");
        }
        // A timeout cannot cancel an ioredis command on the shared connection.
        const ping = (this.pendingPing ??= this.redis.ping().finally(() => {
          this.pendingPing = undefined;
        }));
        if ((await ping) !== "PONG") {
          throw new Error("Redis returned an unexpected PING response");
        }
      })
      .withTimeout(timeout);
  }
}
