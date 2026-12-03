import { MikroORM } from "@mikro-orm/core";
import {
  HealthCheckRegistry,
  type HealthIndicatorResult,
  HealthIndicatorService,
} from "@nest-boot/health-check";
import {
  type BeforeApplicationShutdown,
  Injectable,
  type OnModuleInit,
  Optional,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";

/** Checks the ORM connection on demand and automatically registers database health. */
@Injectable()
export class DatabaseHealthIndicator
  implements OnModuleInit, BeforeApplicationShutdown
{
  private readonly healthIndicator = new HealthIndicatorService();
  private pendingProbe?: Promise<void>;
  private initialized = false;
  private shuttingDown = false;

  /**
   * Creates the automatically registered database indicator.
   * @param orm - Existing ORM instance
   * @param moduleRef - Optional Nest module reference for non-global registry lookup
   */
  constructor(
    private readonly orm: MikroORM,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  /** Registers the deferred database health check without opening connections at startup. */
  onModuleInit(): void {
    const registry = this.resolveRegistry();
    if (!registry?.enabled) {
      return;
    }

    const connection = this.orm.em.getConnection() as unknown as {
      connected?: boolean;
      close?: (...args: unknown[]) => Promise<unknown>;
    };
    if (connection.connected) {
      this.initialized = true;
    }
    if (typeof connection.close === "function") {
      const originalClose = connection.close.bind(connection);
      connection.close = async (...args: unknown[]) => {
        this.initialized = true;
        return await originalClose(...args);
      };
    }

    registry.register(() => this.pingCheck());
  }

  /** Marks the indicator as shutting down so late probes do not initialize connections. */
  beforeApplicationShutdown(): void {
    this.shuttingDown = true;
  }

  private resolveRegistry(): HealthCheckRegistry | undefined {
    try {
      return this.moduleRef?.get(HealthCheckRegistry, { strict: false });
    } catch {
      return undefined;
    }
  }

  /**
   * Checks database readiness, initializing a lazy connection once on the first probe
   * while never reconnecting a previously closed connection.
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
        // polling cannot accumulate stalled connections or queries.
        const probe = (this.pendingProbe ??= this.runProbe().finally(() => {
          this.pendingProbe = undefined;
        }));
        await probe;
      })
      .withTimeout(timeout);
  }

  private async runProbe(): Promise<void> {
    if (this.shuttingDown) {
      throw new Error("Database connection is shutting down");
    }

    const connection = this.orm.em.getConnection() as unknown as {
      connected?: boolean;
      ensureConnection: () => Promise<void>;
      getNativeClient?: () => Promise<unknown>;
    };

    if (!this.initialized) {
      if (connection.connected) {
        this.initialized = true;
      } else {
        await connection.ensureConnection();
        if (connection.constructor.name === "PgliteConnection") {
          const client = (await connection.getNativeClient?.()) as
            | { waitReady?: Promise<unknown> }
            | undefined;
          await client?.waitReady;
        }
        this.initialized = true;
      }
    }

    const result = await this.orm.checkConnection();
    if (!result.ok) {
      throw new Error(result.reason);
    }
  }
}
