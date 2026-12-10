# @nest-boot/health-check

Shared health check indicator registration, custom indicator sessions, and `GET /health` execution for Nest Boot on NestJS 12. Infrastructure modules (`DatabaseModule`, `RedisModule`, and `QueueModule`) import `HealthCheckModule` and register their indicators into `HealthCheckRegistry` unless `healthCheck: false` is configured on that module.

Call `HealthCheckModule.forRoot({ path?, decorators? })` (or `HealthCheckModule.forRootAsync({ path?, decorators?, ... })`) in `AppModule` to mount the `GET /health` HTTP endpoint (marked with `@Public()` and `VERSION_NEUTRAL` by default). Omitting `HealthCheckModule.forRoot()` / `forRootAsync()` leaves `/health` unmounted while keeping `HealthCheckRegistry`, `HealthIndicatorService`, and programmatic `HealthCheckService.check()` available:

```ts
HealthCheckModule.forRoot({
  path: "/readyz",
  decorators: [UseGuards(InternalProbeGuard)],
});
```

`path` and `decorators` are synchronous top-level options on both `HealthCheckModule.forRoot` and `HealthCheckModule.forRootAsync`.

Register custom indicators through `HealthCheckRegistry.register(...indicators)` and inject `HealthIndicatorService` (compatible with NestJS Custom Health Indicators: `check(key).up()`, `check(key).down()`, `check(key).degraded()`, and `check(key).attempt()`):

```ts
import {
  HealthCheckModule,
  HealthCheckRegistry,
  HealthIndicatorService,
} from "@nest-boot/health-check";
import { Injectable, Module, type OnModuleInit } from "@nestjs/common";

@Injectable()
export class FeatureHealthIndicator implements OnModuleInit {
  private ready = false;

  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly healthCheckRegistry: HealthCheckRegistry,
  ) {}

  onModuleInit(): void {
    this.ready = true;
    this.healthCheckRegistry.register(() => this.isHealthy("feature"));
  }

  isHealthy(key: string) {
    const indicator = this.healthIndicatorService.check(key);
    return this.ready ? indicator.up() : indicator.down("Not ready");
  }
}

@Module({
  imports: [HealthCheckModule],
  providers: [FeatureHealthIndicator],
})
export class FeatureModule {}
```

`GET /health` reads the current registry on every request: healthy (`up` or `degraded`) checks return HTTP 200, and unhealthy (`down` or `shutting_down`) checks return HTTP 503. `check(key).attempt()` omits raw probe return values and thrown exception messages from `/health` responses and server logs by default (logging a generic failure warning via Nest `Logger`), exposing only metadata explicitly attached through `.withData()`, `.withSuccessData()`, or `.withFailureData()`. With no registered indicators, `GET /health` returns an empty healthy result. `HealthCheckService.check()` remains available for programmatic checks. Responses always include `Cache-Control: no-cache, no-store, must-revalidate`.

The endpoint follows Nest's global prefix configuration (`/health` without a global prefix, `/api/health` with `app.setGlobalPrefix("api")`) and declares `VERSION_NEUTRAL` so URI versioning does not prefix `/v1` onto the probe URL. To expose `/health` outside the global prefix, use Nest's standard exclusion:

```ts
import { RequestMethod } from "@nestjs/common";

app.setGlobalPrefix("api", {
  exclude: [{ path: "health", method: RequestMethod.GET }],
});
```

By default, `HealthCheckModule.forRoot()` applies `Public()` from `@nest-boot/common` so global `AuthGuard` setups allow unauthenticated health probes without depending on `@nest-boot/auth`. Pass synchronous top-level `decorators` in `forRoot` or `forRootAsync` (including metadata decorators or DI-injected `@UseGuards`, `@UseInterceptors`, `@UsePipes`, and `@UseFilters`) to customize access control.

## Package tests

Unit and HTTP tests exercise the compiled ESM entry so Nest constructor metadata and coverage describe the published code. Build the package before running tests directly.
