import fs from "node:fs";

import { Logger, ServiceUnavailableException } from "@nestjs/common";

import { HealthCheckRegistry } from "../health-check.registry.js";
import type { HealthIndicatorFunction } from "../types/health-indicator-function.type.js";
import { HealthCheckService } from "./health-check.service.js";
import { HealthIndicatorService } from "./health-indicator.service.js";

describe("HealthCheckService", () => {
  let registry: HealthCheckRegistry;
  let service: HealthCheckService;

  beforeEach(() => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    registry = new HealthCheckRegistry();
    service = new HealthCheckService(registry);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads the application version once across probes", async () => {
    const read = vi
      .spyOn(fs, "readFileSync")
      .mockReturnValueOnce('{"version":"1.2.3-beta.1"}');
    const app = new HealthCheckService();
    expect((await app.check()).version).toBe("1.2.3-beta.1");
    expect((await app.check()).version).toBe("1.2.3-beta.1");
    expect(read).toHaveBeenCalledExactlyOnceWith("package.json", "utf8");
  });

  it.each(["{", "{}", '{"version":42}', '{"version":" "}'])(
    "omits unavailable versions without failing the probe for %s",
    async (manifest) => {
      vi.spyOn(fs, "readFileSync").mockReturnValueOnce(manifest);
      const result = await new HealthCheckService().check();
      expect(result.status).toBe("ok");
      expect(result).not.toHaveProperty("version");
    },
  );

  it("returns a healthy empty result when no indicators or registry are present", async () => {
    const empty = {
      status: "ok",
      version: expect.any(String),
      info: {},
      error: {},
      details: {},
    };

    expect(await service.check()).toEqual(empty);
    expect(await new HealthCheckService().check()).toEqual(empty);
  });

  it("aggregates synchronous, asynchronous, and HealthCheckAttempt indicators", async () => {
    const indicatorService = new HealthIndicatorService();
    const first: HealthIndicatorFunction = () => ({
      database: { status: "up", connection: "primary" },
    });
    const second: HealthIndicatorFunction = async () => {
      await Promise.resolve();
      return { cache: { status: "up" } };
    };
    const third: HealthIndicatorFunction = indicatorService
      .check("storage")
      .attempt(() => ({ bucket: "assets" }))
      .withSuccessData((res) => ({ bucket: res.bucket }));

    registry.register(first, second, third);

    expect(await service.check()).toMatchObject({
      status: "ok",
      version: expect.any(String),
      info: {
        database: { status: "up", connection: "primary" },
        cache: { status: "up" },
        storage: { status: "up", bucket: "assets" },
      },
      error: {},
      details: {
        database: { status: "up", connection: "primary" },
        cache: { status: "up" },
        storage: { status: "up", bucket: "assets" },
      },
    });
  });

  it("returns degraded overall status without throwing when an indicator is degraded and none are down", async () => {
    registry.register(
      () => ({ database: { status: "up" } }),
      () => ({ search: { status: "degraded", message: "slow replica" } }),
    );

    expect(await service.check()).toEqual({
      status: "degraded",
      version: expect.any(String),
      info: {
        database: { status: "up" },
        search: { status: "degraded", message: "slow replica" },
      },
      error: {},
      details: {
        database: { status: "up" },
        search: { status: "degraded", message: "slow replica" },
      },
    });
  });

  it("preserves failed and successful details in ServiceUnavailableException response", async () => {
    registry.register(
      () => ({ database: { status: "down", message: "unavailable" } }),
      () => ({ cache: { status: "up" } }),
    );

    const error = await service.check().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: "error",
      version: expect.any(String),
      info: { cache: { status: "up" } },
      error: { database: { status: "down", message: "unavailable" } },
      details: {
        cache: { status: "up" },
        database: { status: "down", message: "unavailable" },
      },
    });
  });

  it("preserves failed status in details and omits info entry when duplicate keys collide", async () => {
    registry.register(
      () => ({ redis: { status: "down", message: "primary down" } }),
      () => ({ redis: { status: "up" } }),
    );

    const error = await service.check().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: "error",
      version: expect.any(String),
      info: {},
      error: { redis: { status: "down", message: "primary down" } },
      details: { redis: { status: "down", message: "primary down" } },
    });
  });

  it("preserves failed indicators whose keys match Object.prototype properties", async () => {
    const indicatorService = new HealthIndicatorService();
    registry.register(
      () => indicatorService.check("constructor").down("broken constructor"),
      () => indicatorService.check("toString").up(),
      () => indicatorService.check("__proto__").down("broken proto"),
    );

    const error = await service.check().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const response = (error as ServiceUnavailableException).getResponse() as {
      status: string;
      info: Record<string, unknown>;
      error: Record<string, unknown>;
      details: Record<string, unknown>;
    };
    expect(response.status).toBe("error");
    expect(Object.hasOwn(response.info, "toString")).toBe(true);
    expect(Object.hasOwn(response.error, "constructor")).toBe(true);
    expect(Object.hasOwn(response.error, "__proto__")).toBe(true);
    expect(Object.hasOwn(response.details, "constructor")).toBe(true);
    expect(Object.hasOwn(response.details, "__proto__")).toBe(true);
  });

  it("reports shutting_down with ServiceUnavailableException after beforeApplicationShutdown", async () => {
    registry.register(() => ({ database: { status: "up" } }));
    service.beforeApplicationShutdown();

    const error = await service.check().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: "shutting_down",
      version: expect.any(String),
      info: { database: { status: "up" } },
      error: {},
      details: { database: { status: "up" } },
    });
  });

  it("supports explicit indicator arrays and dynamically added indicators across calls", async () => {
    expect(await service.check([() => ({ direct: { status: "up" } })])).toEqual(
      {
        status: "ok",
        version: expect.any(String),
        info: { direct: { status: "up" } },
        error: {},
        details: { direct: { status: "up" } },
      },
    );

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
});
