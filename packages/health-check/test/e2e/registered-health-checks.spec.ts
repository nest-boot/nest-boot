import { ServiceUnavailableException } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { type HealthIndicatorFunction, TerminusModule } from "@nestjs/terminus";
import { Test, type TestingModule } from "@nestjs/testing";

import {
  HealthCheckController,
  HealthCheckRegistry,
  HealthCheckService,
} from "../../src/index.js";

describe("registered health checks", () => {
  let module: TestingModule;
  let registry: HealthCheckRegistry;
  let service: HealthCheckService;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [TerminusModule],
      providers: [HealthCheckRegistry, HealthCheckService],
    })
      .setLogger({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })
      .compile();
    registry = module.get(HealthCheckRegistry);
    service = module.get(HealthCheckService);
  });

  afterEach(async () => {
    await module.close();
  });

  it("returns Terminus's healthy empty result when nothing is registered", async () => {
    expect(await service.check()).toEqual({
      status: "ok",
      info: {},
      error: {},
      details: {},
    });
  });

  it("ignores registered indicators when the registry is disabled", () => {
    const disabled = new HealthCheckRegistry(false);
    disabled.register(() => ({ cache: { status: "up" } }));
    expect(disabled.enabled).toBe(false);
    expect(disabled.healthIndicators).toEqual([]);
  });

  it("aggregates synchronous and asynchronous indicators from multiple registrations", async () => {
    const first: HealthIndicatorFunction = () => ({
      database: { status: "up", connection: "primary" },
    });
    const second: HealthIndicatorFunction = async () => {
      await Promise.resolve();
      return { cache: { status: "up" } };
    };
    const third: HealthIndicatorFunction = () => ({
      storage: { status: "up" },
    });
    registry.register(first);
    registry.register(second, third);

    expect(registry.healthIndicators).toEqual([first, second, third]);
    const details = {
      database: { status: "up", connection: "primary" },
      cache: { status: "up" },
      storage: { status: "up" },
    };
    expect(await service.check()).toEqual({
      status: "ok",
      info: details,
      error: {},
      details,
    });
  });

  it("preserves failed and successful details in Terminus's unavailable response", async () => {
    registry.register(
      () => ({ database: { status: "down", message: "unavailable" } }),
      () => ({ cache: { status: "up" } }),
    );

    const error = await service.check().catch((error: unknown) => error);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: "error",
      info: { cache: { status: "up" } },
      error: { database: { status: "down", message: "unavailable" } },
      details: {
        cache: { status: "up" },
        database: { status: "down", message: "unavailable" },
      },
    });
  });

  it("runs checks again and includes indicators registered after a previous check", async () => {
    let healthy = true;
    const check = vi.fn<() => { cache: { status: "up" | "down" } }>(() => ({
      cache: { status: healthy ? "up" : "down" },
    }));
    registry.register(check);
    expect((await service.check()).status).toBe("ok");

    healthy = false;
    registry.register(() => ({ database: { status: "up" } }));
    await expect(service.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    healthy = true;
    expect((await service.check()).details).toEqual({
      cache: { status: "up" },
      database: { status: "up" },
    });
    expect(check).toHaveBeenCalledTimes(3);
  });

  it("propagates unexpected indicator failures", async () => {
    const failure = new Error("unexpected failure");
    registry.register(() => {
      throw failure;
    });

    await expect(service.check()).rejects.toBe(failure);
  });

  /**
   * Returns test controller and mocked HTTP adapter.
   * @returns Test controller and mocked dependencies.
   */
  function createController() {
    const adapter = { setHeader: vi.fn() };
    const host = new HttpAdapterHost();
    host.httpAdapter = adapter as unknown as HttpAdapterHost["httpAdapter"];
    return {
      adapter,
      controller: new HealthCheckController(service, host),
    };
  }

  it("disables caching before awaiting checks in the controller", async () => {
    let complete!: () => void;
    const ready = new Promise<void>((resolve) => {
      complete = resolve;
    });
    registry.register(async () => {
      await ready;
      return { cache: { status: "up" } };
    });
    const { adapter, controller } = createController();
    const response = {};
    const pending = controller.check(response);
    expect(adapter.setHeader).toHaveBeenCalledWith(
      response,
      "Cache-Control",
      "no-cache, no-store, must-revalidate",
    );
    complete();
    await expect(pending).resolves.toEqual({
      status: "ok",
      info: { cache: { status: "up" } },
      error: {},
      details: { cache: { status: "up" } },
    });
  });

  it.each(["unhealthy", "unexpected"])(
    "propagates %s checks after setting Cache-Control",
    async (kind) => {
      const failure = new Error("unexpected failure");
      registry.register(() => {
        if (kind === "unexpected") {
          throw failure;
        }
        return { cache: { status: "down" } };
      });
      const { adapter, controller } = createController();
      await expect(controller.check({})).rejects.toBeInstanceOf(
        kind === "unexpected" ? Error : ServiceUnavailableException,
      );
      expect(adapter.setHeader).toHaveBeenCalledOnce();
    },
  );
});
