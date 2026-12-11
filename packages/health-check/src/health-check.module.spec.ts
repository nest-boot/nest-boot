import { HealthCheckModule } from "./health-check.module.js";

it.each(["", "   ", " /health", "/health "])(
  "rejects a blank or untrimmed path %j",
  (path) => {
    expect(() => HealthCheckModule.forRoot({ path })).toThrow(
      "Health check path must be a non-empty trimmed string",
    );
  },
);
