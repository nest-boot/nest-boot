import { HealthCheckRegistry } from "./health-check.registry.js";
import type { HealthIndicatorFunction } from "./types/health-indicator-function.type.js";

describe("HealthCheckRegistry", () => {
  it("enables registration by default and preserves indicator order", () => {
    const registry = new HealthCheckRegistry();
    const first: HealthIndicatorFunction = () => ({ db: { status: "up" } });
    const second: HealthIndicatorFunction = () => ({ cache: { status: "up" } });

    registry.register(first);
    registry.register(second);

    expect(registry.enabled).toBe(true);
    expect(registry.healthIndicators).toEqual([first, second]);
  });

  it("ignores registered indicators when disabled", () => {
    const disabled = new HealthCheckRegistry(false);
    disabled.register(() => ({ cache: { status: "up" } }));

    expect(disabled.enabled).toBe(false);
    expect(disabled.healthIndicators).toEqual([]);
  });
});
