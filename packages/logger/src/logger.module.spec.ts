import { REQUEST, RequestContext, RESPONSE } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { PINO_HTTP, PINO_LOGGER } from "./logger.constants.js";
import { LoggerModule } from "./logger.module.js";

const {
  mockChildLogger,
  mockConfiguredPinoLogger,
  mockLoggerMiddleware,
  mockPino,
  mockPinoHttp,
} = vi.hoisted(() => {
  const mockChildLogger = {
    ctx: "child",
  };
  const mockConfiguredPinoLogger = {
    child: vi.fn(() => mockChildLogger),
  };
  const mockPino = vi.fn();
  const mockLoggerMiddleware = Object.assign(
    vi.fn((req: { log?: unknown }) => {
      req.log = {
        child: vi.fn(() => mockChildLogger),
      };
    }),
    { logger: mockConfiguredPinoLogger },
  );
  const mockPinoHttp = vi.fn(() => mockLoggerMiddleware);
  return {
    mockChildLogger,
    mockConfiguredPinoLogger,
    mockLoggerMiddleware,
    mockPino,
    mockPinoHttp,
  };
});

vi.mock("pino", () => ({
  __esModule: true,
  default: mockPino,
}));

vi.mock("./pino-http.js", () => ({
  __esModule: true,
  default: mockPinoHttp,
}));

describe("LoggerModule", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });
  it.each(["direct", "forRoot", "forRootAsync"] as const)(
    "provides one configured pino-http middleware instance (%s)",
    async (mode) => {
      const useFactory = vi.fn(async () => {
        await Promise.resolve();
        return { enabled: false, timestamp: false };
      });
      const loggerModule =
        mode === "direct"
          ? LoggerModule
          : mode === "forRoot"
            ? LoggerModule.forRoot({ enabled: false })
            : LoggerModule.forRootAsync({ useFactory });

      const moduleRef = await Test.createTestingModule({
        imports: [loggerModule],
      }).compile();

      try {
        expect(moduleRef.get(PINO_HTTP)).toBe(mockLoggerMiddleware);
        expect(mockPinoHttp).toHaveBeenCalledTimes(1);
        if (mode === "forRoot") {
          expect(mockPinoHttp).toHaveBeenCalledWith(
            expect.objectContaining({ enabled: false }),
          );
        } else if (mode === "forRootAsync") {
          expect(useFactory).toHaveBeenCalledTimes(1);
          expect(mockPinoHttp).toHaveBeenCalledWith(
            expect.objectContaining({ enabled: false, timestamp: false }),
          );
        }
      } finally {
        await moduleRef.close();
      }
    },
  );

  it("binds the application logger to HTTP and background contexts until shutdown", async () => {
    const app = await Test.createTestingModule({
      imports: [LoggerModule],
    }).compile();
    const readLogger = (ctx: RequestContext) => ctx.get(PINO_LOGGER);
    let job!: { id: string; type: string; moduleRef: ModuleRef };
    try {
      await app.init();
      const moduleRef = app.get(ModuleRef);
      job = { id: "job-id", type: "job", moduleRef };
      const req = {};
      const res = {};
      const http = new RequestContext({
        id: "http-id",
        type: "http",
        moduleRef,
      });
      http.set(REQUEST, req);
      http.set(RESPONSE, res);
      expect(await RequestContext.run(readLogger, http)).toBe(mockChildLogger);
      expect(mockLoggerMiddleware).toHaveBeenCalledWith(req, res);

      expect(await RequestContext.run(readLogger, job)).toBe(mockChildLogger);
      expect(mockConfiguredPinoLogger.child).toHaveBeenCalledWith({
        ctx: { id: job.id, type: job.type },
      });
      expect(mockPino).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }

    expect(await RequestContext.run(readLogger, job)).toBeUndefined();
  });
});
