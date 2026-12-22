import { RequestContext } from "@nest-boot/request-context";
import { Injectable } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";

const {
  mockConfiguredPinoLogger,
  mockLoggerMiddleware,
  mockPino,
  mockPinoLogger,
} = vi.hoisted(() => {
  const mockPinoLogger = {
    child: vi.fn(),
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    trace: vi.fn(),
    warn: vi.fn(),
  };
  const mockPino = vi.fn(() => mockPinoLogger);
  const mockConfiguredPinoLogger = {
    debug: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    trace: vi.fn(),
    warn: vi.fn(),
  };
  const mockLoggerMiddleware = {
    logger: mockConfiguredPinoLogger,
  };

  return {
    mockConfiguredPinoLogger,
    mockLoggerMiddleware,
    mockPino,
    mockPinoLogger,
  };
});

vi.mock("pino", () => ({
  __esModule: true,
  default: mockPino,
}));

import { BINDINGS, PINO_HTTP, PINO_LOGGER } from "./logger.constants.js";
import { Logger } from "./logger.js";

@Injectable()
class ParentService {
  constructor(readonly logger: Logger) {}
}

const modules: TestingModule[] = [];

describe("Logger", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    await Promise.all(modules.splice(0).map((moduleRef) => moduleRef.close()));
  });

  it("should default context to the parent class name and allow overriding it", async () => {
    const logger = await createLogger();

    expect(logger.getContext()).toBe("ParentService");

    logger.setContext("CustomContext");

    expect(logger.getContext()).toBe("CustomContext");
  });

  it("should merge bindings into request context", async () => {
    vi.spyOn(RequestContext, "get").mockReturnValue({
      requestId: "request-1",
    });
    const set = vi
      .spyOn(RequestContext, "set")
      .mockImplementation(() => undefined);
    const logger = await createLogger();

    logger.assign({
      tenantId: "tenant-1",
    });

    expect(set).toHaveBeenCalledWith(BINDINGS, {
      requestId: "request-1",
      tenantId: "tenant-1",
    });
  });

  it("should assign bindings when request context has no existing bindings", async () => {
    vi.spyOn(RequestContext, "get").mockReturnValue(undefined);
    const set = vi
      .spyOn(RequestContext, "set")
      .mockImplementation(() => undefined);
    const logger = await createLogger();

    logger.assign({
      tenantId: "tenant-1",
    });

    expect(set).toHaveBeenCalledWith(BINDINGS, {
      tenantId: "tenant-1",
    });
  });

  it("should log with the global pino logger when request context is inactive", async () => {
    vi.spyOn(RequestContext, "get").mockImplementation(() => {
      throw new Error("Request context is not active");
    });
    const logger = await createLogger();

    logger.verbose("trace message");
    logger.debug("debug message", "DebugContext");
    logger.log("info message", { requestId: "request-1" }, "Override");
    logger.warn("warn message");
    logger.error("error message");

    expect(mockPino).toHaveBeenCalledTimes(1);
    expect(mockPinoLogger.trace).toHaveBeenCalledWith(
      {
        context: "ParentService",
      },
      "trace message",
    );
    expect(mockPinoLogger.debug).toHaveBeenCalledWith(
      {
        context: "DebugContext",
      },
      "debug message",
    );
    expect(mockPinoLogger.info).toHaveBeenCalledWith(
      {
        context: "Override",
        requestId: "request-1",
      },
      "info message",
    );
    expect(mockPinoLogger.warn).toHaveBeenCalledWith(
      {
        context: "ParentService",
      },
      "warn message",
    );
    expect(mockPinoLogger.error).toHaveBeenCalledWith(
      {
        context: "ParentService",
      },
      "error message",
    );
  });

  it.each(["fallback", "request"])(
    "preserves Nest error arguments with the %s logger",
    async (mode) => {
      const requestLogger = { error: vi.fn() };
      vi.spyOn(RequestContext, "get").mockImplementation((token) => {
        if (mode === "fallback") {
          throw new Error("No request");
        }
        if (token === PINO_LOGGER) {
          return requestLogger;
        }
        if (token === BINDINGS) {
          return { requestId: "request-1" };
        }
        return undefined;
      });
      const logger = await createLogger();
      const output =
        mode === "request" ? requestLogger.error : mockPinoLogger.error;
      const requestBindings =
        mode === "request" ? { requestId: "request-1" } : {};
      const error = new Error("boom");
      const stack = "Error: boom\n    at handler (app.ts:1:1)";
      const cases: { args: unknown[]; bindings: Record<string, unknown> }[] = [
        { args: ["Context"], bindings: { context: "Context" } },
        { args: [stack], bindings: { stack, context: "ParentService" } },
        { args: [stack, "Context"], bindings: { stack, context: "Context" } },
        { args: ["Context", stack], bindings: { stack, context: "Context" } },
        {
          args: [{ orderId: "42" }, stack, "Context"],
          bindings: { orderId: "42", stack, context: "Context" },
        },
        {
          args: [{ orderId: "42" }, "opaque trace", "Context"],
          bindings: {
            orderId: "42",
            stack: "opaque trace",
            context: "Context",
          },
        },
        {
          args: [stack, { orderId: "42" }, "Context"],
          bindings: { orderId: "42", stack, context: "Context" },
        },
        {
          args: [{ orderId: "42" }, "Context", stack],
          bindings: { orderId: "42", stack, context: "Context" },
        },
        {
          args: [error, stack, "Context"],
          bindings: { err: error, stack, context: "Context" },
        },
        {
          args: ["opaque trace", "Context"],
          bindings: { stack: "opaque trace", context: "Context" },
        },
        {
          args: [{ err: error, jobId: "job-1" }, "Context"],
          bindings: { err: error, jobId: "job-1", context: "Context" },
        },
        { args: [error], bindings: { err: error, context: "ParentService" } },
        { args: [undefined, "Context"], bindings: { context: "Context" } },
        {
          args: [undefined, { orderId: "42" }, "Context"],
          bindings: { orderId: "42", context: "Context" },
        },
        {
          args: [{ orderId: "42" }, stack, undefined],
          bindings: { orderId: "42", stack, context: "ParentService" },
        },
      ];
      const invokeError = logger.error.bind(logger) as (
        message: string | Error,
        ...optionalParams: unknown[]
      ) => void;
      for (const { args, bindings } of cases) {
        invokeError("boom", ...args);
        expect(output).toHaveBeenLastCalledWith(
          { ...requestBindings, ...bindings },
          "boom",
        );
      }
      logger.error(error);
      expect(output).toHaveBeenLastCalledWith(
        { ...requestBindings, err: error, context: "ParentService" },
        "boom",
      );
    },
  );

  it("should use the module-configured logger when request context is inactive", async () => {
    vi.spyOn(RequestContext, "get").mockImplementation(() => {
      throw new Error("Request context is not active");
    });
    const logger = await createLogger(true);

    logger.log("configured message");

    expect(mockConfiguredPinoLogger.info).toHaveBeenCalledWith(
      {
        context: "ParentService",
      },
      "configured message",
    );
    expect(mockPino).not.toHaveBeenCalled();
  });

  it("should log with request-scoped pino logger and bindings", async () => {
    const requestLogger = {
      warn: vi.fn(),
    };
    vi.spyOn(RequestContext, "get").mockImplementation((token) => {
      if (token === PINO_LOGGER) {
        return requestLogger;
      }
      if (token === BINDINGS) {
        return {
          requestId: "request-1",
        };
      }
      return undefined;
    });
    const logger = await createLogger();

    logger.warn("warn message");

    expect(requestLogger.warn).toHaveBeenCalledWith(
      {
        context: "ParentService",
        requestId: "request-1",
      },
      "warn message",
    );
  });

  it("should log with empty bindings when request context has no bindings", async () => {
    const requestLogger = {
      debug: vi.fn(),
    };
    vi.spyOn(RequestContext, "get").mockImplementation((token) => {
      if (token === PINO_LOGGER) {
        return requestLogger;
      }
      return undefined;
    });
    const logger = await createLogger();

    logger.debug("debug message");

    expect(requestLogger.debug).toHaveBeenCalledWith(
      {
        context: "ParentService",
      },
      "debug message",
    );
  });

  it("should serialize an Error second argument as { err } on non-error log levels", async () => {
    const requestLogger = {
      warn: vi.fn(),
    };
    vi.spyOn(RequestContext, "get").mockImplementation((token) => {
      if (token === PINO_LOGGER) {
        return requestLogger;
      }
      return undefined;
    });
    const logger = await createLogger();
    const cause = new Error("upstream timeout");

    logger.warn("Retrying upstream request", cause);

    expect(requestLogger.warn).toHaveBeenCalledWith(
      {
        err: cause,
        context: "ParentService",
      },
      "Retrying upstream request",
    );

    logger.warn("Retrying upstream request", undefined, "RetryWorker");

    expect(requestLogger.warn).toHaveBeenLastCalledWith(
      {
        context: "RetryWorker",
      },
      "Retrying upstream request",
    );
  });
});

/**
 * Returns logger configured for the test.
 * @param configured - Whether to include an explicit logger configuration.
 * @returns Logger configured for the test.
 */
async function createLogger(configured = false) {
  const providers: Parameters<typeof Test.createTestingModule>[0]["providers"] =
    [Logger, ParentService];

  if (configured) {
    providers?.push({
      provide: PINO_HTTP,
      useValue: mockLoggerMiddleware,
    });
  }

  const moduleRef = await Test.createTestingModule({
    providers,
  }).compile();
  modules.push(moduleRef);

  return moduleRef.get(ParentService).logger;
}
