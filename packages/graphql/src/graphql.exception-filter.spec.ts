import { ZodValidationException } from "@nest-boot/validator";
import {
  type ArgumentsHost,
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { GraphQLError } from "graphql";
import { z } from "zod";

import { GraphQLExceptionFilter } from "./graphql.exception-filter.js";

/**
 * Creates a minimal execution host stub for `GraphQLExceptionFilter.catch`.
 * @param type - Execution context type (`"graphql"` or `"http"`).
 * @returns Stubbed `ArgumentsHost`.
 */
function createHost(type: "graphql" | "http") {
  return {
    getType: vi.fn(() => type),
  } as unknown as ArgumentsHost;
}

/**
 * Instantiates `GraphQLExceptionFilter` with a spy logger.
 * @param debug - Whether debug details are enabled.
 * @returns Filter instance and spy for `logger.error`.
 */
function createFilter(debug = true) {
  const errorLog = vi.fn();
  return {
    errorLog,
    filter: new GraphQLExceptionFilter(
      {
        error: errorLog,
      } as unknown as Logger,
      { debug },
    ),
  };
}

describe("GraphQLExceptionFilter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns GraphQL errors unchanged", () => {
    const { filter } = createFilter();
    const error = new GraphQLError("already graphql");

    expect(filter.transform(error)).toBe(error);
  });

  it("uses the Nest errorCode as the single GraphQL error code", () => {
    const { filter } = createFilter(false);
    const error = new NotFoundException("Project not found", {
      errorCode: "PROJECT_NOT_FOUND",
    });

    expect(filter.transform(error).extensions).toEqual({
      code: "PROJECT_NOT_FOUND",
    });
  });

  it.each([
    [new UnauthorizedException(), "UNAUTHORIZED"],
    [new ForbiddenException(), "FORBIDDEN"],
    [new NotFoundException(), "NOT_FOUND"],
  ] as const)("falls back to the HTTP status name for %s", (error, code) => {
    const { filter } = createFilter(false);

    expect(filter.transform(error).extensions).toEqual({ code });
  });

  it("transforms HTTP exceptions with string and object responses", () => {
    const { filter } = createFilter();

    expect(
      filter.transform(new HttpException("bad input", HttpStatus.BAD_REQUEST)),
    ).toMatchObject({
      message: "bad input",
      extensions: {
        code: "BAD_REQUEST",
        stack: expect.any(String),
      },
    });

    expect(
      filter.transform(new BadRequestException({ reason: "bad reason" })),
    ).toMatchObject({
      message: "bad reason",
      extensions: {
        code: "BAD_REQUEST",
        stack: expect.any(String),
      },
    });
    expect(filter.transform(new BadRequestException({}))).toMatchObject({
      message: "INTERNAL_SERVER_ERROR",
      extensions: {
        code: "BAD_REQUEST",
      },
    });
    expect(
      filter.transform(
        new BadRequestException({
          message: ["email must be an email", "name should not be empty"],
        }),
      ),
    ).toMatchObject({
      message: "email must be an email, name should not be empty",
      extensions: {
        code: "BAD_REQUEST",
      },
    });
    expect(
      filter.transform(
        new HttpException(null as unknown as string, HttpStatus.BAD_REQUEST),
      ),
    ).toMatchObject({
      message: "INTERNAL_SERVER_ERROR",
      extensions: {
        code: "BAD_REQUEST",
      },
    });
  });

  it("transforms structured and Zod validation errors into BAD_USER_INPUT and ignores malformed ones", () => {
    const { filter } = createFilter();

    expect(
      filter.transform(
        new BadRequestException(
          {
            statusCode: 400,
            message: "Validation failed",
            error: "Bad Request",
            validationErrors: [
              {
                code: "invalid_format",
                field: ["email"],
                message: "Invalid email address",
              },
              {
                code: "too_small",
                field: ["users", 0, "password"],
                message: "Too small",
              },
            ],
          },
          { errorCode: "INVALID_PROFILE" },
        ),
      ),
    ).toMatchObject({
      message: "Validation failed",
      extensions: {
        code: "BAD_USER_INPUT",
        validationErrors: [
          {
            code: "invalid_format",
            field: ["email"],
            message: "Invalid email address",
          },
          {
            code: "too_small",
            field: ["users", 0, "password"],
            message: "Too small",
          },
        ],
      },
    });

    const parsed = z
      .object({ email: z.email() })
      .safeParse({ email: "invalid" });
    expect(parsed.success).toBe(false);
    if (parsed.success) {
      throw new Error("Expected Zod validation to fail");
    }
    expect(
      filter.transform(new ZodValidationException(parsed.error)),
    ).toMatchObject({
      message: "Validation failed",
      extensions: {
        code: "BAD_USER_INPUT",
        validationErrors: [
          {
            code: "invalid_format",
            field: ["email"],
            message: "Invalid email address",
          },
        ],
      },
    });

    const malformed = filter.transform(
      new BadRequestException({
        message: "Validation failed",
        validationErrors: [
          {
            code: "invalid_format",
            field: ["email"],
            message: { rejectedValue: "private" },
          },
        ],
      }),
    );
    expect(malformed.extensions).toMatchObject({ code: "BAD_REQUEST" });
    expect(malformed.extensions).not.toHaveProperty("validationErrors");
  });

  it("masks upstream failures in production and preserves their codes", () => {
    for (const [err, code] of [
      [new BadGatewayException(new Error("private upstream")), "BAD_GATEWAY"],
      [
        new ServiceUnavailableException("offline", {
          errorCode: "SERVICE_DOWN",
        }),
        "SERVICE_DOWN",
      ],
    ] as const) {
      expect(createFilter(false).filter.transform(err)).toMatchObject({
        message: "Internal server error",
        extensions: { code },
      });
      expect(createFilter(true).filter.transform(err).message).toBe(
        err.message,
      );
    }
  });

  it("hides internal error details in production", () => {
    const { filter } = createFilter(false);

    for (const err of [
      new InternalServerErrorException("secret"),
      new Error("secret"),
    ]) {
      expect(filter.transform(err)).toMatchObject({
        message: "Internal server error",
        extensions: {
          code: "INTERNAL_SERVER_ERROR",
        },
      });
    }
  });

  it("logs and handles both GraphQL and HTTP execution contexts", () => {
    const { errorLog, filter } = createFilter();

    const graphqlResult = filter.catch(
      new Error("boom"),
      createHost("graphql"),
    );
    expect(graphqlResult).toBeInstanceOf(GraphQLError);
    expect(errorLog).toHaveBeenCalledWith("boom", { err: graphqlResult });

    const baseCatch = vi
      .spyOn(BaseExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    const httpError = new Error("http boom");
    const httpHost = createHost("http");

    expect(filter.catch(httpError, httpHost)).toBeUndefined();
    expect(errorLog).toHaveBeenCalledWith("http boom", { err: httpError });
    expect(baseCatch).toHaveBeenCalledWith(httpError, httpHost);
  });

  it("resolves via Nest DI when module options are omitted", async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        GraphQLExceptionFilter,
        {
          provide: Logger,
          useValue: { error: vi.fn() },
        },
      ],
    }).compile();

    expect(moduleRef.get(GraphQLExceptionFilter)).toBeInstanceOf(
      GraphQLExceptionFilter,
    );
  });
});
