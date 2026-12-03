import { MikroORM } from "@mikro-orm/core";
import {
  HealthCheckRegistry,
  type HealthIndicatorResult,
  HealthIndicatorService,
} from "@nest-boot/health-check";
import { Injectable, type OnModuleInit, Optional } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";

/** Checks the existing ORM connection and automatically registers database health. */
@Injectable()
export class DatabaseHealthIndicator implements OnModuleInit {
  private readonly healthIndicator = new HealthIndicatorService();
  private pendingCheck?: ReturnType<MikroORM["checkConnection"]>;

  /**
   * Creates the automatically registered database indicator.
   * @param orm - Existing ORM instance
   * @param healthCheckRegistry - Optional application health check registry
   * @param moduleRef - Optional Nest module reference for non-global registry lookup
   */
  constructor(
    private readonly orm: MikroORM,
    @Optional() private readonly healthCheckRegistry?: HealthCheckRegistry,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  /** Initializes the existing lazy connection and registers its deferred health check. */
  async onModuleInit(): Promise<void> {
    const registry = this.resolveRegistry();
    if (!registry?.enabled) {
      return;
    }

    const connection = this.orm.em.getConnection();
    // MikroORM 7 connects lazily. Initialize once during application startup;
    // probes only report readiness and never initialize or reconnect the ORM.
    await connection.ensureConnection();
    if (connection.constructor.name === "PgliteConnection") {
      const client = (await connection.getNativeClient()) as
        | { waitReady?: Promise<unknown> }
        | undefined;
      await client?.waitReady;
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
   * Checks the existing connection without initializing or reconnecting it.
   * @param key - Result key, defaulting to `database`
   * @param timeout - Probe timeout in milliseconds, defaulting to 1,000
   * @returns The database health result
   */
  async pingCheck(
    key = "database",
    timeout = 1000,
  ): Promise<HealthIndicatorResult> {
    return await this.healthIndicator
      .check(key)
      .attempt(async () => {
        // A timeout cannot cancel MikroORM's query. Reuse the pending probe so
        // polling cannot accumulate stalled queries on the shared connection.
        const check = (this.pendingCheck ??= this.orm
          .checkConnection()
          .finally(() => {
            this.pendingCheck = undefined;
          }));
        const result = await check;
        if (!result.ok) {
          throw new Error(result.reason);
        }
      })
      .withTimeout(timeout);
  }
}
