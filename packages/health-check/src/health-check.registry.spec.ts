import { HealthCheckRegistry } from "./health-check.registry.js";
import type { HealthIndicatorFunction } from "./types/health-indicator-function.type.js";

describe("HealthCheckRegistry", () => {
  it("preserves registered indicator order", () => {
    const registry = new HealthCheckRegistry();
    const first: HealthIndicatorFunction = () => ({ db: { status: "up" } });
    const second: HealthIndicatorFunction = () => ({ cache: { status: "up" } });

    registry.register(first);
    registry.register(second);

    expect(registry.healthIndicators).toEqual([first, second]);
  });
});
