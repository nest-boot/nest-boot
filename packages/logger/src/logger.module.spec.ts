import { REQUEST, RequestContext, RESPONSE } from "@nest-boot/request-context";
import { Test } from "@nestjs/testing";

import { PINO_HTTP, PINO_LOGGER } from "./logger.constants.js";
import { LoggerModule } from "./logger.module.js";
import { LoggerCoreModule } from "./logger-core.module.js";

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

  it("registers RequestContext middleware for both HTTP and background contexts", async () => {
    const module = new LoggerCoreModule({});
    const registerMiddleware = vi
      .spyOn(RequestContext, "registerMiddleware")
      .mockImplementation(() => undefined);

    module.onModuleInit();

    const middleware = registerMiddleware.mock.calls[0][1];
    expect(middleware).toBeTypeOf("function");

    const req = {};
    const res = {};
    const httpCtx = {
      get: vi.fn((token) => {
        if (token === REQUEST) {
          return req;
        }
        if (token === RESPONSE) {
          return res;
        }
        return undefined;
      }),
      id: "http-id",
      set: vi.fn(),
      type: "http",
    };
    const next = vi.fn().mockResolvedValue("next-result");

    await expect(middleware(httpCtx as never, next)).resolves.toBe(
      "next-result",
    );
    expect(mockLoggerMiddleware).toHaveBeenCalledWith(req, res);
    expect(httpCtx.set).toHaveBeenCalledWith(PINO_LOGGER, mockChildLogger);

    const jobCtx = {
      get: vi.fn(() => undefined),
      id: "job-id",
      set: vi.fn(),
      type: "job",
    };
    await expect(middleware(jobCtx as never, next)).resolves.toBe(
      "next-result",
    );
    expect(mockConfiguredPinoLogger.child).toHaveBeenCalledWith({
      ctx: {
        id: "job-id",
        type: "job",
      },
    });
    expect(mockPino).not.toHaveBeenCalled();
    expect(jobCtx.set).toHaveBeenCalledWith(PINO_LOGGER, mockChildLogger);
  });
});
