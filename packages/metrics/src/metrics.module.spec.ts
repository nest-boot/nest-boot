import { Injectable, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { Registry } from "@prometheus-io/client";

import { MetricsModule } from "./metrics.module.js";

@Injectable()
class MetricsConsumer {
  constructor(readonly registry: Registry) {}
}

describe("MetricsModule", () => {
  it("supports static module registration with default collector options", async () => {
    @Module({
      imports: [MetricsModule],
      providers: [MetricsConsumer],
    })
    class ConsumerModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [ConsumerModule],
    }).compile();

    try {
      const registry = moduleRef.get(Registry);
      const consumer = moduleRef.get(MetricsConsumer);
      const metricNames = (await registry.getMetricsAsJSON()).map(
        (metric) => metric.name,
      );

      expect(consumer.registry).toBe(registry);
      expect(metricNames).toContain("process_cpu_user_seconds_total");
    } finally {
      await moduleRef.close();
    }
  });

  it.each([false, true])(
    "forwards collector options and supports class-based re-exports (async: %s)",
    async (asyncRegistration) => {
      const options = {
        labels: { service: asyncRegistration ? "async-test" : "sync-test" },
        prefix: asyncRegistration ? "reexport_async_" : "reexport_sync_",
      };

      @Module({
        imports: [
          asyncRegistration
            ? MetricsModule.forRootAsync({
                useFactory: () => Promise.resolve(options),
              })
            : MetricsModule.forRoot(options),
        ],
        exports: [MetricsModule],
      })
      class SharedMetricsModule {}

      @Module({
        imports: [SharedMetricsModule],
        providers: [MetricsConsumer],
      })
      class ReexportConsumerModule {}

      const moduleRef = await Test.createTestingModule({
        imports: [ReexportConsumerModule],
      }).compile();

      try {
        const { registry } = moduleRef.get(MetricsConsumer);
        const metricName = `${options.prefix}process_cpu_user_seconds_total`;
        const metricOutput = await registry.getSingleMetricAsString(metricName);

        expect(metricOutput).toContain(metricName);
        expect(metricOutput).toContain(`service="${options.labels.service}"`);
      } finally {
        await moduleRef.close();
      }
    },
  );
});
