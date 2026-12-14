import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Injectable, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { ConfigModule, ConfigService } from "../../src/index.js";

describe("ConfigModule (e2e)", () => {
  const originalDir = process.cwd();
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), "nest-boot-config-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalDir);
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    rmSync(tempDir, { recursive: true, force: true });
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

    vi.stubEnv("NB_SCOPED_KEY", "scoped-ok");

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

  it.each(["standalone", "Nest"])(
    "loads only .env once when %s reads first",
    async (first) => {
      vi.resetModules();
      const { ConfigService, ConfigModule } =
        await import("../../src/index.js");
      const loadEnvFile = vi.spyOn(process, "loadEnvFile");
      vi.stubEnv("NODE_ENV", "testing");
      vi.stubEnv("NB_EXISTING", "from-process");
      vi.stubEnv("NB_LITERAL", undefined);
      vi.stubEnv("NB_TEST_ONLY", undefined);
      writeFileSync(".testing.env", "NB_TEST_ONLY=unused");
      writeFileSync(
        ".env",
        [
          "NB_EXISTING=from-file",
          'NB_LITERAL="${NB_EXISTING} # literal" # comment',
        ].join("\n"),
      );

      if (first === "standalone") {
        expect(ConfigService.getOrThrow("NB_LITERAL")).toBe(
          "${NB_EXISTING} # literal",
        );
      }
      const moduleRef = await Test.createTestingModule({
        imports: [ConfigModule],
      }).compile();
      try {
        const config = moduleRef.get(ConfigService);
        expect(config).toBe(ConfigService.instance);
        expect(ConfigService.get("NB_EXISTING")).toBe("from-process");
        expect(loadEnvFile).toHaveBeenCalledTimes(1);
        expect(config.get("NB_EXISTING")).toBe("from-process");
        expect(config.getOrThrow("NB_LITERAL")).toBe(
          "${NB_EXISTING} # literal",
        );
        expect(config.get("NB_TEST_ONLY")).toBeUndefined();
        vi.stubEnv("NB_LITERAL", "");
        expect(config.get("NB_LITERAL", "default")).toBe("");
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("propagates file access errors and retries initialization on the next read", async () => {
    vi.resetModules();
    const { ConfigService } = await import("../../src/index.js");
    const error = Object.assign(new Error("Permission denied"), {
      code: "EACCES",
    });
    vi.spyOn(process, "loadEnvFile").mockImplementationOnce(() => {
      throw error;
    });
    vi.stubEnv("NB_RETRY", undefined);
    writeFileSync(".env", "NB_RETRY=loaded");

    expect(() => ConfigService.get("NB_RETRY")).toThrow(error);
    expect(ConfigService.getOrThrow("NB_RETRY")).toBe("loaded");
  });

  it("uses process configuration and defaults when .env is absent", async () => {
    vi.resetModules();
    const { ConfigService, ConfigModule } = await import("../../src/index.js");
    vi.stubEnv("NB_MISSING", undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule],
    }).compile();
    try {
      const config = moduleRef.get(ConfigService);
      expect(config.get("NB_MISSING", "default")).toBe("default");
      expect(ConfigService.get("NB_MISSING", "default")).toBe("default");
      expect(() => ConfigService.getOrThrow("NB_MISSING")).toThrow(
        "NB_MISSING",
      );
      expect(() => config.getOrThrow("NB_MISSING")).toThrow("NB_MISSING");
    } finally {
      await moduleRef.close();
    }
  });
});
