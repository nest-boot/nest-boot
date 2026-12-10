import { Inject, Injectable, Module, Optional } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { ConfigurableModuleBuilder } from "../../src/index.js";

interface SampleOptions {
  endpoint?: string;
}

const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<SampleOptions>()
    .setClassMethodName("forRoot")
    .build({ endpoint: "https://configured.example" });

let coreInstantiations = 0;

@Injectable()
class SampleService {
  readonly endpoint: string;

  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options?: SampleOptions,
  ) {
    this.endpoint = options?.endpoint ?? "https://preset.example";
  }
}

@Module({
  providers: [SampleService],
  exports: [SampleService],
})
class SampleCoreModule {
  constructor() {
    coreInstantiations += 1;
  }
}

@Module({
  imports: [SampleCoreModule],
  exports: [SampleCoreModule],
})
class SampleModule extends ConfigurableModuleClass {}

@Injectable()
class ConsumerService {
  constructor(readonly sampleService: SampleService) {}
}

@Module({
  imports: [SampleModule],
  providers: [ConsumerService],
  exports: [ConsumerService],
})
class FeatureImportingStaticSampleModule {}

describe("ConfigurableModuleBuilder - e2e", () => {
  beforeEach(() => {
    coreInstantiations = 0;
  });

  it("uses preset defaults when only imported statically", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [FeatureImportingStaticSampleModule],
    }).compile();

    try {
      await moduleRef.init();
      const consumer = moduleRef.get(ConsumerService);
      expect(consumer.sampleService.endpoint).toBe("https://preset.example");
      expect(moduleRef.get(SampleService)).toBe(consumer.sampleService);
      expect(coreInstantiations).toBe(1);
    } finally {
      await moduleRef.close();
    }
  });

  it("injects the configured defaults for no-argument registration", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SampleModule.forRoot(), FeatureImportingStaticSampleModule],
    }).compile();
    try {
      expect(moduleRef.get(MODULE_OPTIONS_TOKEN)).toEqual({
        endpoint: "https://configured.example",
      });
      expect(moduleRef.get(ConsumerService).sampleService.endpoint).toBe(
        "https://configured.example",
      );
      expect(coreInstantiations).toBe(1);
    } finally {
      await moduleRef.close();
    }
  });

  it.each(["static-first", "dynamic-first"] as const)(
    "overrides preset options via forRoot without duplicating core providers (%s)",
    async (order) => {
      const configured = SampleModule.forRoot({
        endpoint: "https://override.example",
      });
      const imports =
        order === "static-first"
          ? [FeatureImportingStaticSampleModule, configured]
          : [configured, FeatureImportingStaticSampleModule];

      const moduleRef = await Test.createTestingModule({ imports }).compile();

      try {
        await moduleRef.init();
        const consumer = moduleRef.get(ConsumerService);
        expect(consumer.sampleService.endpoint).toBe(
          "https://override.example",
        );
        expect(moduleRef.get(SampleService)).toBe(consumer.sampleService);
        expect(coreInstantiations).toBe(1);
      } finally {
        await moduleRef.close();
      }
    },
  );

  it.each(["static-first", "dynamic-first"] as const)(
    "overrides preset options via forRootAsync without duplicating core providers (%s)",
    async (order) => {
      const CONFIG_TOKEN = Symbol("CONFIG_TOKEN");

      @Module({
        providers: [
          {
            provide: CONFIG_TOKEN,
            useFactory: async () => {
              await Promise.resolve();
              return "https://async-override.example";
            },
          },
        ],
        exports: [CONFIG_TOKEN],
      })
      class ConfigHostModule {}

      const configured = SampleModule.forRootAsync({
        imports: [ConfigHostModule],
        inject: [CONFIG_TOKEN],
        useFactory: (endpoint: string) => ({ endpoint }),
      });

      @Module({
        imports: [configured],
        exports: [SampleModule],
      })
      class ReexportedSampleModule {}

      const imports =
        order === "static-first"
          ? [FeatureImportingStaticSampleModule, ReexportedSampleModule]
          : [ReexportedSampleModule, FeatureImportingStaticSampleModule];

      const moduleRef = await Test.createTestingModule({ imports }).compile();

      try {
        await moduleRef.init();
        const consumer = moduleRef.get(ConsumerService);
        expect(consumer.sampleService.endpoint).toBe(
          "https://async-override.example",
        );
        expect(moduleRef.get(SampleService)).toBe(consumer.sampleService);
        expect(coreInstantiations).toBe(1);
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("fails fast when forRoot or forRootAsync is registered more than once, including closure factories", async () => {
    await expect(
      Test.createTestingModule({
        imports: [
          SampleModule.forRoot({ endpoint: "https://one.example" }),
          SampleModule.forRoot({ endpoint: "https://two.example" }),
        ],
      }).compile(),
    ).rejects.toThrow(
      "SampleModule.forRoot() / forRootAsync() was registered multiple times",
    );

    const makeAsync = (endpoint: string) =>
      SampleModule.forRootAsync({
        useFactory: () => ({ endpoint }),
      });

    await expect(
      Test.createTestingModule({
        imports: [
          makeAsync("https://closure-one.example"),
          makeAsync("https://closure-two.example"),
        ],
      }).compile(),
    ).rejects.toThrow(
      "SampleModule.forRoot() / forRootAsync() was registered multiple times",
    );
  });

  it("allows re-importing the exact same DynamicModule reference without throwing", async () => {
    const shared = SampleModule.forRoot({ endpoint: "https://shared.example" });

    @Module({ imports: [shared] })
    class SubModuleA {}

    @Module({ imports: [shared] })
    class SubModuleB {}

    const moduleRef = await Test.createTestingModule({
      imports: [SubModuleA, SubModuleB],
    }).compile();

    try {
      expect(moduleRef.get(SampleService).endpoint).toBe(
        "https://shared.example",
      );
      expect(coreInstantiations).toBe(1);
    } finally {
      await moduleRef.close();
    }
  });
});
