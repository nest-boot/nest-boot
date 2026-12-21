import { IS_PUBLIC_KEY, Public } from "@nest-boot/common";
import {
  type CanActivate,
  type ExecutionContext,
  type INestApplication,
  Inject,
  Injectable,
  Module,
  type NestInterceptor,
  Scope,
  UnauthorizedException,
  UseGuards,
  UseInterceptors,
  VersioningType,
} from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import {
  Counter,
  register,
  Registry as ClientRegistry,
} from "@prometheus-io/client";
import { tap } from "rxjs";
import request from "supertest";

import { MetricsModule, Registry } from "../../src/index.js";

const SCRAPE_TOKEN = Symbol("SCRAPE_TOKEN");

@Injectable({ scope: Scope.REQUEST })
class PublicAwareAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic =
      this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) === true;
    const req = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>();
    if (isPublic || req.headers["x-authenticated"] === "1") {
      return true;
    }
    throw new UnauthorizedException();
  }
}

@Injectable()
class ScrapeTokenGuard implements CanActivate {
  constructor(@Inject(SCRAPE_TOKEN) private readonly token: string) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | undefined> }>();
    return req.headers["x-scrape-token"] === this.token;
  }
}

@Injectable()
class MetricsHeaderInterceptor implements NestInterceptor {
  intercept(
    context: ExecutionContext,
    next: Parameters<NestInterceptor["intercept"]>[1],
  ) {
    const res = context
      .switchToHttp()
      .getResponse<{ setHeader: (name: string, value: string) => void }>();
    return next.handle().pipe(
      tap(() => {
        res.setHeader("x-metrics-intercepted", "1");
      }),
    );
  }
}

@Module({
  providers: [{ provide: SCRAPE_TOKEN, useValue: "scrape-secret" }],
  exports: [SCRAPE_TOKEN],
})
class ScrapeAuthModule {}

describe("MetricsModule HTTP integration", () => {
  const apps: INestApplication[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("scrapes custom and default metrics from each application's injected registry", async () => {
    @Injectable()
    class MetricsConsumer {
      constructor(readonly registry: Registry) {}
    }

    for (const name of ["orders", "payments"]) {
      const ref = await Test.createTestingModule({
        imports: [MetricsModule.forRoot({ prefix: `${name}_` })],
        providers: [MetricsConsumer],
      }).compile();
      const app = ref.createNestApplication();
      apps.push(app);
      await app.init();

      const { registry } = app.get(MetricsConsumer);
      expect(registry).toBeInstanceOf(ClientRegistry);
      new Counter({
        name: `${name}_created_total`,
        help: "Number of records created",
        registers: [registry],
      }).inc(3);
    }

    for (const [app, name, other] of [
      [apps[0], "orders", "payments"],
      [apps[1], "payments", "orders"],
    ] as const) {
      const response = await request(app.getHttpServer())
        .get("/metrics")
        .expect(200);
      expect(normalizeContentType(response.headers["content-type"])).toEqual(
        normalizeContentType(ClientRegistry.PROMETHEUS_CONTENT_TYPE),
      );
      expect(response.text).toContain(`${name}_created_total 3\n`);
      expect(response.text).toContain(`${name}_process_cpu_user_seconds_total`);
      expect(response.text).not.toContain(`${other}_created_total`);
      expect(response.text).not.toContain(
        `${other}_process_cpu_user_seconds_total`,
      );
      expect(register.getSingleMetric(`${name}_created_total`)).toBeUndefined();
    }
  });

  it("keeps the registry available without exposing a route on a bare import", async () => {
    const ref = await Test.createTestingModule({
      imports: [MetricsModule],
    }).compile();
    const app = ref.createNestApplication();
    apps.push(app);
    await app.init();
    expect(app.get(Registry)).toBeInstanceOf(Registry);
    await request(app.getHttpServer()).get("/metrics").expect(404);
  });

  it.each(["api", "v2/nested"])(
    "follows the global prefix %s and stays VERSION_NEUTRAL under URI versioning",
    async (prefix) => {
      const moduleRef = await Test.createTestingModule({
        imports: [MetricsModule.forRoot()],
      }).compile();
      const app = moduleRef.createNestApplication();
      apps.push(app);
      app.enableVersioning({
        type: VersioningType.URI,
        defaultVersion: "1",
      });
      app.setGlobalPrefix(prefix);
      await app.init();

      const response = await request(app.getHttpServer())
        .get(`/${prefix}/metrics`)
        .expect(200);
      expect(response.text).toContain("process_cpu_user_seconds_total");
      expect(normalizeContentType(response.headers["content-type"])).toEqual(
        normalizeContentType(app.get(Registry).contentType),
      );
      await request(app.getHttpServer()).get("/metrics").expect(404);
      await request(app.getHttpServer())
        .get(`/${prefix}/v1/metrics`)
        .expect(404);
    },
  );

  it("should expose the content type configured on the registry", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MetricsModule.forRoot()],
    }).compile();
    moduleRef.get(Registry).setContentType(Registry.OPENMETRICS_CONTENT_TYPE);
    const app = moduleRef.createNestApplication();
    apps.push(app);
    await app.init();

    const response = await request(app.getHttpServer())
      .get("/metrics")
      .expect(200);

    expect(normalizeContentType(response.headers["content-type"])).toEqual(
      normalizeContentType(Registry.OPENMETRICS_CONTENT_TYPE),
    );
    expect(response.text.trimEnd().endsWith("# EOF")).toBe(true);
  });

  it.each([
    {
      mode: "sync",
      expectedMetric: "sync_e2e_process_cpu_user_seconds_total",
      expectedLabel: 'service="metrics-e2e"',
    },
    {
      mode: "async",
      expectedMetric: "async_e2e_process_cpu_user_seconds_total",
    },
  ] as const)(
    "exposes configured metrics on /metrics and requires auth by default ($mode registration)",
    async ({ mode, expectedMetric, ...rest }) => {
      const metricsModule =
        mode === "sync"
          ? MetricsModule.forRoot({
              labels: { service: "metrics-e2e" },
              prefix: "sync_e2e_",
            })
          : MetricsModule.forRootAsync({
              useFactory: () => Promise.resolve({ prefix: "async_e2e_" }),
            });
      const moduleRef = await Test.createTestingModule({
        imports: [metricsModule],
        providers: [{ provide: APP_GUARD, useClass: PublicAwareAuthGuard }],
      }).compile();
      const app = moduleRef.createNestApplication();
      apps.push(app);
      await app.init();

      await request(app.getHttpServer()).get("/metrics").expect(401);

      const response = await request(app.getHttpServer())
        .get("/metrics")
        .set("x-authenticated", "1")
        .expect(200);
      expect(normalizeContentType(response.headers["content-type"])).toEqual(
        normalizeContentType(app.get(Registry).contentType),
      );
      expect(response.text).toContain(
        `# HELP ${expectedMetric} Total user CPU time spent in seconds.`,
      );
      if ("expectedLabel" in rest) {
        expect(response.text).toContain(rest.expectedLabel);
      }
    },
  );

  it.each([false, true])(
    "supports custom path and decorators including @Public() and Nest enhancers (async: %s)",
    async (asyncRegistration) => {
      const decorators = [
        Public(),
        UseGuards(ScrapeTokenGuard),
        UseInterceptors(MetricsHeaderInterceptor),
      ];
      const metricsModule = asyncRegistration
        ? MetricsModule.forRootAsync({
            path: "/internal/metrics",
            decorators,
            imports: [ScrapeAuthModule],
            useFactory: () =>
              Promise.resolve({
                prefix: "custom_async_",
              }),
          })
        : (() => {
            const configured = MetricsModule.forRoot({
              prefix: "custom_sync_",
              path: "/internal/metrics",
              decorators,
            });
            return {
              ...configured,
              imports: [...(configured.imports ?? []), ScrapeAuthModule],
            };
          })();

      const moduleRef = await Test.createTestingModule({
        imports: [metricsModule],
        providers: [{ provide: APP_GUARD, useClass: PublicAwareAuthGuard }],
      }).compile();
      const app = moduleRef.createNestApplication();
      apps.push(app);
      await app.init();

      await request(app.getHttpServer()).get("/metrics").expect(404);
      await request(app.getHttpServer()).get("/internal/metrics").expect(403);
      const response = await request(app.getHttpServer())
        .get("/internal/metrics")
        .set("x-scrape-token", "scrape-secret")
        .expect("x-metrics-intercepted", "1")
        .expect(200);
      expect(response.text).toContain(
        asyncRegistration
          ? "custom_async_process_cpu_user_seconds_total"
          : "custom_sync_process_cpu_user_seconds_total",
      );
    },
  );
});

/**
 * Returns normalized media type and parameter components.
 * @param value - Value to inspect or transform.
 * @returns Normalized media type and parameter components.
 */
function normalizeContentType(value: string): string[] {
  return value
    .split(";")
    .map((part) => part.trim())
    .sort();
}
