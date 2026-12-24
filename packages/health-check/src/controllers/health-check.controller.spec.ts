import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";

import { HealthCheckRegistry } from "../health-check.registry.js";
import { HealthCheckService } from "../services/health-check.service.js";
import { HealthCheckController } from "./health-check.controller.js";

class TestHealthCheckController extends HealthCheckController {}

describe("HealthCheckController", () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sets Cache-Control before awaiting checks", async () => {
    const registry = new HealthCheckRegistry();
    const service = new HealthCheckService(registry);
    let complete!: () => void;
    const ready = new Promise<void>((resolve) => {
      complete = resolve;
    });
    registry.register(async () => {
      await ready;
      return { cache: { status: "up" } };
    });

    const { adapter, controller } = createController(service);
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
      version: expect.any(String),
      info: { cache: { status: "up" } },
      error: {},
      details: { cache: { status: "up" } },
    });
  });

  it.each(["unhealthy", "unexpected"] as const)(
    "propagates %s checks after setting Cache-Control",
    async (kind) => {
      const registry = new HealthCheckRegistry();
      const service = new HealthCheckService(registry);
      registry.register(() => {
        if (kind === "unexpected") {
          throw new Error("unexpected failure");
        }
        return { cache: { status: "down" } };
      });

      const { adapter, controller } = createController(service);
      await expect(controller.check({})).rejects.toBeInstanceOf(
        kind === "unexpected" ? Error : ServiceUnavailableException,
      );
      expect(adapter.setHeader).toHaveBeenCalledOnce();
    },
  );
});

/**
 * Creates a `HealthCheckController` wired with a mocked HTTP adapter.
 * @param service - Health check service instance.
 * @returns Controller and mocked adapter spy.
 */
function createController(service: HealthCheckService) {
  const adapter = { setHeader: vi.fn() };
  const host = new HttpAdapterHost();
  host.httpAdapter = adapter as unknown as HttpAdapterHost["httpAdapter"];
  return {
    adapter,
    controller: new TestHealthCheckController(service, host),
  };
}
