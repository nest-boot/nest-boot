import { ConfigService } from "@nest-boot/config";
import { RequestContext } from "@nest-boot/request-context";

import type { LoggerModuleOptions } from "../types/logger-module-options.type.js";
import { createLoggerOptions } from "./create-logger-options.util.js";

/**
 * Creates an isolated ConfigService for the requested NODE_ENV value.
 * @param nodeEnv - Optional NODE_ENV value to configure.
 * @returns Isolated ConfigService instance.
 */
function createConfig(nodeEnv?: string): ConfigService {
  const configService = new ConfigService(
    nodeEnv !== undefined ? { NODE_ENV: nodeEnv } : {},
  );
  Reflect.set(configService, "skipProcessEnv", true);
  return configService;
}

describe("createLoggerOptions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes only supported public logger options at the type level", () => {
    type HasOption<Option extends PropertyKey> =
      Option extends keyof LoggerModuleOptions ? true : false;

    expect(true satisfies HasOption<"autoLogging">).toBe(true);
    expect(true satisfies HasOption<"enabled">).toBe(true);
    expect(true satisfies HasOption<"formatters">).toBe(true);
    expect(true satisfies HasOption<"genReqId">).toBe(true);
    expect(true satisfies HasOption<"redact">).toBe(true);
    expect(true satisfies HasOption<"serializers">).toBe(true);
    expect(true satisfies HasOption<"stream">).toBe(true);
    expect(true satisfies HasOption<"timestamp">).toBe(true);
    expect(false satisfies HasOption<"customLevels">).toBe(false);
    expect(false satisfies HasOption<"level">).toBe(false);
    expect(false satisfies HasOption<"useOnlyCustomLevels">).toBe(false);
  });

  it("applies Nest Boot defaults while preserving supplied options and stripping unsupported runtime keys", () => {
    const genReqId = () => "custom-id";
    const ignore = () => false;
    const serializers = { secret: () => "hidden" };
    const customProps = vi.fn(() => ({ unsupported: true }));
    const customReceivedMessage = vi.fn(() => "unsupported-message");

    const options = createLoggerOptions(
      {
        autoLogging: { ignore },
        customLevels: { audit: 35 },
        customProps,
        customReceivedMessage,
        enabled: false,
        genReqId,
        level: "silent",
        serializers,
        timestamp: false,
        transport: { target: "pino-pretty" },
        useOnlyCustomLevels: true,
      } as unknown as LoggerModuleOptions,
      createConfig("test"),
    );

    expect(options.enabled).toBe(false);
    expect(options.redact).toEqual([
      "req.headers.authorization",
      "req.headers.cookie",
    ]);
    expect(options.autoLogging).toEqual({ ignore });
    expect(options.serializers).toBe(serializers);
    expect(options.timestamp).toBe(false);
    expect(options.genReqId).toBe(genReqId);
    expect(options.genReqId?.({} as never, {} as never)).toBe("custom-id");
    expect(options.customReceivedMessage?.({} as never, {} as never)).toBe(
      "request received",
    );
    expect(options.customProps?.({} as never, {} as never)).toEqual({});
    expect(options).not.toHaveProperty("customLevels");
    expect(options).not.toHaveProperty("level");
    expect(options).not.toHaveProperty("transport");
    expect(options).not.toHaveProperty("useOnlyCustomLevels");
  });

  it("resolves default request id, bindings, and non-production x-logging autoLogging ignore", () => {
    const options = createLoggerOptions(undefined, createConfig("test"));
    const autoLogging = options.autoLogging as {
      ignore: (req: { headers: Record<string, string | undefined> }) => boolean;
    };

    expect(autoLogging.ignore({ headers: { "x-logging": "false" } })).toBe(
      true,
    );
    expect(autoLogging.ignore({ headers: {} })).toBe(false);

    const prodAutoLogging = createLoggerOptions(
      undefined,
      createConfig("production"),
    ).autoLogging as {
      ignore: (req: { headers: Record<string, string | undefined> }) => boolean;
    };
    expect(prodAutoLogging.ignore({ headers: { "x-logging": "false" } })).toBe(
      false,
    );

    vi.spyOn(RequestContext, "isActive").mockReturnValue(true);
    vi.spyOn(RequestContext, "get").mockReturnValue({ tenantId: "tenant-1" });
    vi.spyOn(RequestContext, "id", "get").mockReturnValue("ctx-id");

    expect(options.genReqId?.({} as never, {} as never)).toBe("ctx-id");
    expect(options.customProps?.({} as never, {} as never)).toEqual({
      tenantId: "tenant-1",
    });

    vi.spyOn(RequestContext, "get").mockReturnValue(undefined);
    expect(options.customProps?.({} as never, {} as never)).toEqual({});
  });

  it("falls back to random UUID and empty props when RequestContext is inactive", () => {
    const options = createLoggerOptions(
      { autoLogging: false },
      createConfig("test"),
    );

    vi.spyOn(RequestContext, "isActive").mockReturnValue(false);
    vi.spyOn(RequestContext, "id", "get").mockReturnValue(
      undefined as unknown as string,
    );

    expect(options.autoLogging).toBe(false);
    expect(options.customProps?.({} as never, {} as never)).toEqual({});
    expect(options.genReqId?.({} as never, {} as never)).toEqual(
      expect.any(String),
    );
  });
});
