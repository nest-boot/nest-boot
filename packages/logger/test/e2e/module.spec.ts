import { Writable } from "node:stream";

import { RequestContext } from "@nest-boot/request-context";
import {
  Controller,
  type DynamicModule,
  Get,
  type INestApplication,
  Injectable,
  Res,
  type Type,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import type { Response } from "express";

import {
  Logger,
  LoggerModule,
  type LoggerModuleOptions,
} from "../../src/index.js";

@Injectable()
class ConfiguredLoggerConsumer {
  constructor(readonly logger: Logger) {}
}

@Controller("logger")
class ConfiguredLoggerController {
  constructor(private readonly logger: Logger) {}

  @Get()
  log(): { ok: true } {
    this.logger.log("inside HTTP context", { secret: "http-secret" });

    return { ok: true };
  }

  @Get("download")
  download(@Res({ passthrough: true }) res: Response): { ok: true } {
    res.setHeader("set-cookie", "session=response-secret; HttpOnly");
    return { ok: true };
  }
}

describe("LoggerModule - e2e", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("keeps concurrent applications' logger streams separate across shutdown", async () => {
    const open = async () => {
      const output: string[] = [];
      const container = await Test.createTestingModule({
        imports: [LoggerModule.forRoot({ stream: createOutputStream(output) })],
        providers: [ConfiguredLoggerConsumer],
      }).compile();
      await container.init();
      const { logger } = container.get(ConfiguredLoggerConsumer);
      const moduleRef = container.get(ModuleRef);
      return {
        container,
        output,
        log: (msg: string) =>
          RequestContext.run(
            () => {
              logger.log(msg);
            },
            {
              type: "queue",
              moduleRef,
              id: msg,
            },
          ),
      };
    };
    const a = await open();
    try {
      const b = await open();
      try {
        await Promise.all([a.log("first"), b.log("second")]);
      } finally {
        await b.container.close();
      }
      await a.log("after close");
      expect(parseRecords(a.output).map((record) => record.ctx)).toEqual([
        { type: "queue", id: "first" },
        { type: "queue", id: "after close" },
      ]);
      expect(parseRecords(b.output).map((record) => record.ctx)).toEqual([
        { type: "queue", id: "second" },
      ]);
    } finally {
      await a.container.close();
    }
  });

  it("defaults context to the consumer class name and allows overriding it", async () => {
    const logger = await createLoggerFromModule(
      LoggerModule.forRoot({ enabled: false }),
    );

    expect(logger.getContext()).toBe(ConfiguredLoggerConsumer.name);
    logger.setContext("CustomE2EContext");
    expect(logger.getContext()).toBe("CustomE2EContext");
  });

  it("applies formatters, redaction, serializers, and error serialization across fallback and RequestContext", async () => {
    const output: string[] = [];
    const logger = await createConfiguredLogger({
      formatters: {
        level: (label) => ({ severity: label }),
      },
      redact: ["secret"],
      serializers: {
        account: (account: { id: string }) => ({ id: account.id }),
      },
      stream: createOutputStream(output),
      timestamp: false,
    });
    const error = new Error("operation failed");

    logger.log("outside request context", {
      account: { id: "outside-account", secret: "account-secret" },
      secret: "outside-secret",
    });
    logger.error(error, { orderId: "42" }, "OrdersService");

    await RequestContext.run(
      () => {
        logger.log("inside queue context", {
          account: { id: "queue-account", secret: "account-secret" },
          secret: "queue-secret",
        });
      },
      { id: "queue-context", type: "queue", moduleRef: app?.get(ModuleRef) },
    );

    const records = parseRecords(output);
    expect(records).toEqual([
      expect.objectContaining({
        account: { id: "outside-account" },
        context: ConfiguredLoggerConsumer.name,
        msg: "outside request context",
        secret: "[Redacted]",
        severity: "info",
      }),
      expect.objectContaining({
        context: "OrdersService",
        err: expect.objectContaining({
          message: "operation failed",
          stack: error.stack,
        }),
        msg: "operation failed",
        orderId: "42",
        severity: "error",
      }),
      expect.objectContaining({
        account: { id: "queue-account" },
        context: ConfiguredLoggerConsumer.name,
        ctx: {
          id: "queue-context",
          type: "queue",
        },
        msg: "inside queue context",
        secret: "[Redacted]",
        severity: "info",
      }),
    ]);
    expect(records.every((record) => !("time" in record))).toBe(true);
  });

  it("honors disabled logging across sync and async configuration", async () => {
    const syncOutput: string[] = [];
    const syncLogger = await createConfiguredLogger({
      enabled: false,
      stream: createOutputStream(syncOutput),
    });
    syncLogger.log("outside request context");
    await RequestContext.run(
      () => {
        syncLogger.log("inside queue context");
      },
      { type: "queue", moduleRef: app?.get(ModuleRef) },
    );
    expect(syncOutput).toEqual([]);
    const output: string[] = [];
    const useFactory = vi.fn(async (): Promise<LoggerModuleOptions> => {
      await Promise.resolve();
      return {
        enabled: false,
        stream: createOutputStream(output),
      };
    });
    const asyncLogger = await createLoggerFromModule(
      LoggerModule.forRootAsync({ useFactory }),
    );

    asyncLogger.log("outside request context");
    await RequestContext.run(
      () => {
        asyncLogger.log("inside queue context");
      },
      { type: "queue", moduleRef: app?.get(ModuleRef) },
    );
    expect(useFactory).toHaveBeenCalledTimes(1);
    expect(output).toEqual([]);
  });

  it("preserves configured logging and route bindings for HTTP request contexts", async () => {
    const output: string[] = [];
    await createConfiguredLogger({
      autoLogging: false,
      redact: ["secret"],
      stream: createOutputStream(output),
      timestamp: false,
    });
    if (!app) {
      throw new Error("Expected Nest application to be initialized");
    }
    await app.listen(0);

    const response = await fetch(`${await app.getUrl()}/logger`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    const records = parseRecords(output);
    expect(records).toEqual([
      expect.objectContaining({
        context: ConfiguredLoggerController.name,
        ctx: expect.objectContaining({ type: "http" }),
        msg: "inside HTTP context",
        route: {
          controller: ConfiguredLoggerController.name,
          handler: "log",
          path: "/logger",
        },
        secret: "[Redacted]",
      }),
    ]);
    expect(records[0]).not.toHaveProperty("time");
  });

  it("strips query strings from req.url and redacts default sensitive headers and query params", async () => {
    const output: string[] = [];
    await createConfiguredLogger({
      stream: createOutputStream(output),
      timestamp: false,
    });
    if (!app) {
      throw new Error("Expected Nest application to be initialized");
    }
    await app.listen(0);

    const response = await fetch(
      `${await app.getUrl()}/logger/download?token=secret-token&api_key=secret-key&page=2`,
      {
        headers: {
          authorization: "Bearer secret-jwt",
          cookie: "session=request-secret",
          "x-api-key": "secret-header-key",
        },
      },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });

    const rawOutput = output.join("");
    expect(rawOutput).not.toContain("secret-token");
    expect(rawOutput).not.toContain("secret-key");
    expect(rawOutput).not.toContain("secret-jwt");
    expect(rawOutput).not.toContain("request-secret");
    expect(rawOutput).not.toContain("secret-header-key");
    expect(rawOutput).not.toContain("response-secret");

    const records = parseRecords(output);
    const completed = records.find(
      (record) => record.msg === "request completed",
    );
    expect(completed).toEqual(
      expect.objectContaining({
        req: expect.objectContaining({
          headers: expect.objectContaining({
            authorization: "[Redacted]",
            cookie: "[Redacted]",
            "x-api-key": "[Redacted]",
          }),
          query: {
            api_key: "[Redacted]",
            page: "2",
            token: "[Redacted]",
          },
          url: "/logger/download",
        }),
        res: expect.objectContaining({
          headers: expect.objectContaining({
            "set-cookie": "[Redacted]",
          }),
        }),
      }),
    );
  });

  it("truncates nested objects using default depth 5 and clamps custom depth up to 10", async () => {
    const deepPayload = {
      l1: {
        l2: {
          l3: {
            l4: {
              l5: {
                l6: {
                  l7: {
                    l8: {
                      l9: {
                        l10: {
                          l11: { value: "too-deep" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    const defaultOutput: string[] = [];
    const defaultLogger = await createConfiguredLogger({
      stream: createOutputStream(defaultOutput),
      timestamp: false,
    });
    defaultLogger.log("default depth", deepPayload);
    expect(parseRecords(defaultOutput)[0]).toEqual(
      expect.objectContaining({
        l1: {
          l2: {
            l3: {
              l4: {
                l5: {
                  l6: "[Object]",
                },
              },
            },
          },
        },
      }),
    );

    const shallowOutput: string[] = [];
    const shallowLogger = await createConfiguredLogger({
      depth: 1,
      stream: createOutputStream(shallowOutput),
      timestamp: false,
    });
    shallowLogger.log("shallow depth", {
      ...deepPayload,
      snowflakeId: 9007199254740993n,
    });
    expect(shallowOutput.join("")).toContain('"snowflakeId":9007199254740993');
    expect(parseRecords(shallowOutput)[0]).toEqual(
      expect.objectContaining({
        l1: {
          l2: "[Object]",
        },
      }),
    );

    const cappedOutput: string[] = [];
    const cappedLogger = await createConfiguredLogger({
      depth: 20,
      stream: createOutputStream(cappedOutput),
      timestamp: false,
    });
    cappedLogger.log("capped depth", {
      ...deepPayload,
      snowflakeId: 9007199254740993n,
    });
    expect(cappedOutput.join("")).toContain('"snowflakeId":9007199254740993');
    expect(parseRecords(cappedOutput)[0]).toEqual(
      expect.objectContaining({
        l1: {
          l2: {
            l3: {
              l4: {
                l5: {
                  l6: {
                    l7: {
                      l8: {
                        l9: {
                          l10: {
                            l11: "[Object]",
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    );
  });

  /**
   * Returns logger resolved from the configured test module.
   * @param options - Configuration for this operation.
   * @returns Logger resolved from the configured test module.
   */
  async function createConfiguredLogger(
    options: LoggerModuleOptions,
  ): Promise<Logger> {
    return await createLoggerFromModule(LoggerModule.forRoot(options));
  }

  /**
   * Returns logger injected into the test consumer.
   * @param loggerModule - Logger module registration to test.
   * @returns Logger injected into the test consumer.
   */
  async function createLoggerFromModule(
    loggerModule: DynamicModule | Type,
  ): Promise<Logger> {
    await app?.close();

    const module = await Test.createTestingModule({
      imports: [loggerModule],
      controllers: [ConfiguredLoggerController],
      providers: [ConfiguredLoggerConsumer],
    }).compile();

    app = module.createNestApplication();
    await app.init();

    return app.get(ConfiguredLoggerConsumer).logger;
  }
});

/**
 * Returns writable stream that captures output chunks.
 * @param output - Captured output chunks.
 * @returns Writable stream that captures output chunks.
 */
function createOutputStream(output: string[]): Writable {
  return new Writable({
    write(chunk, _encoding, callback) {
      output.push(chunk.toString());
      callback();
    },
  });
}

/**
 * Returns structured log records parsed from the captured output.
 * @param output - Captured output chunks.
 * @returns Structured log records parsed from the captured output.
 */
function parseRecords(output: string[]): Record<string, unknown>[] {
  return output
    .join("")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((record) => JSON.parse(record) as Record<string, unknown>);
}
