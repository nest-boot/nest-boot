# @nest-boot/health-check

Shared health check indicator registration and Terminus execution for Nest Boot on NestJS 12 and Terminus 12. Infrastructure modules (`DatabaseModule`, `RedisModule`, and `QueueModule`) automatically mount `HealthCheckModule` and register their indicators into `HealthCheckRegistry` unless `healthCheck: false` is configured on that module, exposing `GET /health` marked with `@Public()` and `VERSION_NEUTRAL` by default.

Applications only need to call `HealthCheckModule.forRoot` / `HealthCheckModule.forRootAsync` in `AppModule` when overriding `path`, `decorators`, or `enabled` (or import `HealthCheckModule` directly when no auto-registering infrastructure modules are used):

```ts
HealthCheckModule.forRoot({
  enabled: true,
  path: "/readyz",
  decorators: [UseGuards(InternalProbeGuard)],
});
```

Setting `enabled: false` (synchronously or via `forRootAsync`) unmounts the `/health` controller, skips loading `@nestjs/terminus`, and ignores all registered indicators.

Register custom functions through `HealthCheckRegistry.register(...indicators)`, usually in a feature provider's `onModuleInit` (with `HealthCheckModule` imported in that feature module). Each function returns a Terminus health indicator result, synchronously or asynchronously. Registration appends to the existing list and does not execute the functions.

```ts
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import { Injectable, Module, type OnModuleInit } from "@nestjs/common";

@Injectable()
export class FeatureHealth implements OnModuleInit {
  private ready = false;

  constructor(private readonly registry: HealthCheckRegistry) {}

  onModuleInit(): void {
    this.ready = true;
    this.registry.register(() => ({
      feature: { status: this.ready ? "up" : "down" },
    }));
  }
}

@Module({
  imports: [HealthCheckModule],
  providers: [FeatureHealth],
})
export class FeatureModule {}
```

`GET /health` reads the current registry on every request and preserves Terminus's result and exceptions: healthy checks return HTTP 200, and unhealthy checks return HTTP 503. With no registered indicators, Terminus returns an empty healthy result. `HealthCheckService.check()` remains available for programmatic checks when enabled. Responses always include `Cache-Control: no-cache, no-store, must-revalidate`.

The endpoint follows Nest's global prefix configuration (`/health` without a global prefix, `/api/health` with `app.setGlobalPrefix("api")`) and declares `VERSION_NEUTRAL` so URI versioning does not prefix `/v1` onto the probe URL. To expose `/health` outside the global prefix, use Nest's standard exclusion:

```ts
import { RequestMethod } from "@nestjs/common";

app.setGlobalPrefix("api", {
  exclude: [{ path: "health", method: RequestMethod.GET }],
});
```

By default, `HealthCheckModule` applies `Public()` from `@nest-boot/common` so global `AuthGuard` setups allow unauthenticated health probes without depending on `@nest-boot/auth`. Pass `decorators` in `forRoot` or `forRootAsync` (including metadata decorators or DI-injected `@UseGuards`, `@UseInterceptors`, `@UsePipes`, and `@UseFilters`) to customize access control.

## Package tests

Unit and HTTP tests exercise the compiled ESM entry so Nest constructor metadata and coverage describe the published code. Build the package before running tests directly.
