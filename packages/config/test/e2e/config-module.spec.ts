import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { Inject, Injectable, Module } from "@nestjs/common";
import { ConditionalModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import {
  ConfigModule,
  ConfigService,
  type ConfigType,
  registerAs,
} from "../../src/index.js";

describe("ConfigModule (e2e)", () => {
  let tempDir: string;
  const touchedKeys = new Set<string>();

  /**
   * Records an environment variable key for post-test cleanup.
   * @param key - Environment variable name.
   */
  function trackKey(key: string) {
    touchedKeys.add(key);
  }

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "nest-boot-config-"));
  });

  afterEach(() => {
    for (const key of touchedKeys) {
      Reflect.deleteProperty(process.env, key);
    }
    touchedKeys.clear();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it("loads the environment before Nest scans conditional imports", async () => {
    const key = "NB_EARLY_FEATURE";
    trackKey(key);
    const envFilePath = join(tempDir, "early.env");
    writeFileSync(envFilePath, key + "=on\n");

    @Module({})
    class OptionalFeature {}

    const validate = vi.fn(async (env: Record<string, unknown>) => env);
    const root = ConfigModule.forRoot({ envFilePath, validate });
    const feature = ConditionalModule.registerWhen(
      OptionalFeature,
      (env) => env[key] === "on",
    );
    await ConfigModule.envVariablesLoaded;
    expect(process.env[key]).toBe("on");

    const ref = await Test.createTestingModule({
      imports: [root, feature],
    }).compile();
    try {
      expect(ref.get(OptionalFeature)).toBeInstanceOf(OptionalFeature);
      expect(ref.get(ConfigService).get(key)).toBe("on");
      expect(validate).toHaveBeenCalledTimes(1);
    } finally {
      await ref.close();
    }
  });

  it("scopes ConfigService to modules that explicitly import ConfigModule", async () => {
    @Injectable()
    class ScopedConsumer {
      constructor(readonly configService: ConfigService) {}
    }

    @Module({
      imports: [ConfigModule],
      providers: [ScopedConsumer],
      exports: [ScopedConsumer],
    })
    class ScopedFeatureModule {}

    @Injectable()
    class UnscopedConsumer {
      constructor(readonly configService: ConfigService) {}
    }

    @Module({
      providers: [UnscopedConsumer],
    })
    class MissingImportModule {}

    trackKey("NB_SCOPED_KEY");
    process.env.NB_SCOPED_KEY = "scoped-ok";

    const okRef = await Test.createTestingModule({
      imports: [ScopedFeatureModule],
    }).compile();

    try {
      expect(okRef.get(ScopedConsumer).configService.get("NB_SCOPED_KEY")).toBe(
        "scoped-ok",
      );
    } finally {
      await okRef.close();
    }

    await expect(
      Test.createTestingModule({
        imports: [ScopedFeatureModule, MissingImportModule],
      }).compile(),
    ).rejects.toThrow(/UnscopedConsumer/);
  });

  it("overrides preset options via forRoot with env expansion and schema validation", async () => {
    const envPath = join(tempDir, "custom.env");
    trackKey("NB_HOST");
    trackKey("NB_PORT");
    trackKey("NB_URL");
    writeFileSync(
      envPath,
      [
        "NB_HOST=api.internal",
        "NB_PORT=8080",
        "NB_URL=https://${NB_HOST}:${NB_PORT}",
      ].join("\n"),
    );

    @Injectable()
    class DomainConsumer {
      constructor(readonly configService: ConfigService) {}
    }

    @Module({
      imports: [ConfigModule],
      providers: [DomainConsumer],
      exports: [DomainConsumer],
    })
    class DomainModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          envFilePath: envPath,
          validationSchema: z.object({
            NB_HOST: z.string(),
            NB_PORT: z.coerce.number(),
            NB_URL: z.string(),
          }),
        }),
        DomainModule,
      ],
    }).compile();

    try {
      const consumer = moduleRef.get(DomainConsumer);
      expect(consumer.configService.get("NB_PORT")).toBe(8080);
      expect(consumer.configService.get("NB_URL")).toBe(
        "https://api.internal:8080",
      );
      expect(moduleRef.get(ConfigService)).toBe(consumer.configService);
    } finally {
      await moduleRef.close();
    }
  });

  it("supports forFeature self-import, registerAs, and asProvider after loading env files", async () => {
    const envPath = join(tempDir, "feature.env");
    trackKey("NB_FEATURE_PREFIX");
    writeFileSync(envPath, "NB_FEATURE_PREFIX=nb-prod\n");

    const storageNamespace = registerAs("nbFeature", () => ({
      prefix: process.env.NB_FEATURE_PREFIX ?? "fallback",
    }));

    const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
      new ConfigurableModuleBuilder<{ prefix: string }>()
        .setClassMethodName("forRoot")
        .build();

    @Module({})
    class ConsumerConfigurableModule extends ConfigurableModuleClass {}

    @Injectable()
    class FeatureService {
      readonly snapshotPrefix: string;

      constructor(
        @Inject(storageNamespace.KEY)
        readonly ns: ConfigType<typeof storageNamespace>,
        @Inject(MODULE_OPTIONS_TOKEN)
        readonly viaAsProvider: { prefix: string },
        readonly configService: ConfigService,
      ) {
        this.snapshotPrefix =
          this.configService.get<string>("nbFeature.prefix") ?? "";
      }
    }

    @Module({
      imports: [
        ConfigModule.forFeature(storageNamespace),
        ConsumerConfigurableModule.forRootAsync(storageNamespace.asProvider()),
      ],
      providers: [FeatureService],
      exports: [FeatureService],
    })
    class FeatureModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ envFilePath: envPath }), FeatureModule],
    }).compile();

    try {
      const svc = moduleRef.get(FeatureService);
      expect(svc.ns.prefix).toBe("nb-prod");
      expect(svc.viaAsProvider).toEqual({ prefix: "nb-prod" });
      expect(svc.snapshotPrefix).toBe("nb-prod");
      expect(moduleRef.get(ConfigService)).toBe(svc.configService);
    } finally {
      await moduleRef.close();
    }
  });

  it("rejects load on forRoot in favor of ConfigModule.forFeature", async () => {
    const sampleNs = registerAs("sample", () => ({ ok: true }));

    await expect(
      Test.createTestingModule({
        imports: [ConfigModule.forRoot({ load: [sampleNs] } as never)],
      }).compile(),
    ).rejects.toThrow("ConfigModule.forFeature");
  });
});
