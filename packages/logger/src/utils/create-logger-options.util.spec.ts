import { RequestContext } from "@nest-boot/request-context";

import { createConfigStub } from "../../../config/test/fixtures/create-config-stub.mjs";
import type { LoggerModuleOptions } from "../types/logger-module-options.type.js";
import {
  createLoggerOptions,
  DEFAULT_DEPTH,
  DEFAULT_REDACT,
  MAX_DEPTH,
} from "./create-logger-options.util.js";
import { serializeRequest } from "./serialize-request.util.js";

describe("createLoggerOptions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes only supported public logger options at the type level", () => {
    type HasOption<Option extends PropertyKey> =
      Option extends keyof LoggerModuleOptions ? true : false;

    expect(true satisfies HasOption<"autoLogging">).toBe(true);
    expect(true satisfies HasOption<"depth">).toBe(true);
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
      createConfigStub({ NODE_ENV: "testing" }),
    );

    expect(DEFAULT_DEPTH).toBe(5);
    expect(MAX_DEPTH).toBe(10);
    expect(options.depthLimit).toBe(5);
    expect(options.enabled).toBe(false);
    expect(options.redact).toEqual(DEFAULT_REDACT);
    expect(options.autoLogging).toEqual({ ignore });
    expect(options.serializers).toEqual({
      req: serializeRequest,
      ...serializers,
    });
    expect(options.hooks?.streamWrite).toBeTypeOf("function");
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

  it("allows overriding serializers.req and clamps depth and depthLimit within [0, MAX_DEPTH]", () => {
    const customReqSerializer = vi.fn((req: unknown) => req);

    const cappedOptions = createLoggerOptions(
      {
        depth: 25,
        serializers: { req: customReqSerializer },
      },
      createConfigStub({ NODE_ENV: "testing" }),
    );
    expect(cappedOptions.serializers?.req).toBe(customReqSerializer);
    expect(cappedOptions.depthLimit).toBe(MAX_DEPTH);
    expect(cappedOptions.hooks?.streamWrite).toBeTypeOf("function");

    const infiniteDepthOptions = createLoggerOptions(
      { depth: Number.POSITIVE_INFINITY },
      createConfigStub({ NODE_ENV: "testing" }),
    );
    expect(infiniteDepthOptions.depthLimit).toBe(MAX_DEPTH);
    expect(infiniteDepthOptions.hooks?.streamWrite).toBeTypeOf("function");

    const nanDepthOptions = createLoggerOptions(
      { depth: Number.NaN },
      createConfigStub({ NODE_ENV: "testing" }),
    );
    expect(nanDepthOptions.depthLimit).toBe(DEFAULT_DEPTH);

    const zeroDepthOptions = createLoggerOptions(
      { depth: 0 },
      createConfigStub({ NODE_ENV: "testing" }),
    );
    expect(zeroDepthOptions.depthLimit).toBe(1);
    expect(zeroDepthOptions.hooks?.streamWrite).toBeTypeOf("function");

    const negativeDepthOptions = createLoggerOptions(
      { depth: -3 },
      createConfigStub({ NODE_ENV: "testing" }),
    );
    expect(negativeDepthOptions.depthLimit).toBe(1);

    const deeperOptions = createLoggerOptions(
      { depth: 8 },
      createConfigStub({ NODE_ENV: "testing" }),
    );
    expect(deeperOptions.depthLimit).toBe(8);
    expect(deeperOptions.hooks?.streamWrite).toBeTypeOf("function");
  });

  it("resolves default request id, bindings, and non-production x-logging autoLogging ignore", () => {
    const options = createLoggerOptions(
      undefined,
      createConfigStub({ NODE_ENV: "testing" }),
    );
    const autoLogging = options.autoLogging as {
      ignore: (req: { headers: Record<string, string | undefined> }) => boolean;
    };

    expect(autoLogging.ignore({ headers: { "x-logging": "false" } })).toBe(
      true,
    );
    expect(autoLogging.ignore({ headers: {} })).toBe(false);

    const prodAutoLogging = createLoggerOptions(
      undefined,
      createConfigStub({ NODE_ENV: "production", DEBUG: "true" }),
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
      createConfigStub({ NODE_ENV: "testing" }),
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
