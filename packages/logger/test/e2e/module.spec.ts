import { Writable } from "node:stream";

import { RequestContext } from "@nest-boot/request-context";
import {
  Controller,
  type DynamicModule,
  Get,
  type INestApplication,
  Injectable,
  type Type,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";

import {
  Logger,
  LoggerModule,
  type LoggerModuleOptions,
} from "../../src/index.js";
import { LoggerCoreModule } from "../../src/logger-core.module.js";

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
}

describe("LoggerModule - e2e", () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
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
      { id: "queue-context", type: "queue" },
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

  it("honors disabled logging across sync, async, and direct construction", async () => {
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
      { type: "queue" },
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
      { type: "queue" },
    );
    expect(useFactory).toHaveBeenCalledTimes(1);
    expect(output).toEqual([]);

    class Worker {}
    const directModule = new LoggerCoreModule({
      enabled: false,
      stream: createOutputStream(output),
    });
    directModule.onModuleInit();

    await RequestContext.run(
      () => {
        new Logger(new Worker()).log("directly constructed logger");
      },
      { type: "queue" },
    );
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
