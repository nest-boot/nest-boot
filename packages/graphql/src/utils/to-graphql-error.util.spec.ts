import { ZodValidationException } from "@nest-boot/validator";
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { GraphQLError } from "graphql";
import { z } from "zod";

import { toGraphQLError } from "./to-graphql-error.util.js";

describe("toGraphQLError", () => {
  it("returns GraphQL errors unchanged", () => {
    const error = new GraphQLError("already graphql");

    expect(toGraphQLError(error)).toBe(error);
  });

  it("uses the Nest errorCode as the single GraphQL error code", () => {
    const error = new NotFoundException("Project not found", {
      errorCode: "PROJECT_NOT_FOUND",
    });

    expect(toGraphQLError(error, false).extensions).toEqual({
      code: "PROJECT_NOT_FOUND",
    });
  });

  it.each([
    [new UnauthorizedException(), "UNAUTHORIZED"],
    [new ForbiddenException(), "FORBIDDEN"],
    [new NotFoundException(), "NOT_FOUND"],
  ] as const)("falls back to the HTTP status name for %s", (error, code) => {
    expect(toGraphQLError(error, false).extensions).toEqual({ code });
  });

  it("transforms HTTP exceptions with string and object responses", () => {
    expect(
      toGraphQLError(new HttpException("bad input", HttpStatus.BAD_REQUEST)),
    ).toMatchObject({
      message: "bad input",
      extensions: {
        code: "BAD_REQUEST",
        stack: expect.any(String),
      },
    });

    expect(
      toGraphQLError(new BadRequestException({ reason: "bad reason" })),
    ).toMatchObject({
      message: "bad reason",
      extensions: {
        code: "BAD_REQUEST",
        stack: expect.any(String),
      },
    });
    expect(toGraphQLError(new BadRequestException({}))).toMatchObject({
      message: "INTERNAL_SERVER_ERROR",
      extensions: {
        code: "BAD_REQUEST",
      },
    });
    expect(
      toGraphQLError(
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
      toGraphQLError(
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
    expect(
      toGraphQLError(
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
      toGraphQLError(new ZodValidationException(parsed.error)),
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

    const malformed = toGraphQLError(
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
    for (const [err, code, message] of [
      [
        new BadGatewayException(new Error("private upstream")),
        "BAD_GATEWAY",
        "Bad Gateway",
      ],
      [
        new ServiceUnavailableException("offline", {
          errorCode: "SERVICE_DOWN",
        }),
        "SERVICE_DOWN",
        "offline",
      ],
    ] as const) {
      expect(toGraphQLError(err, false)).toMatchObject({
        message: "Internal server error",
        extensions: { code },
      });
      expect(toGraphQLError(err, true).message).toBe(message);
    }
  });

  it("hides internal error details in production", () => {
    for (const err of [
      new InternalServerErrorException("secret"),
      new Error("secret"),
    ]) {
      expect(toGraphQLError(err, false)).toMatchObject({
        message: "Internal server error",
        extensions: {
          code: "INTERNAL_SERVER_ERROR",
        },
      });
    }
  });

  it("normalizes a rejection without an Error object", () => {
    expect(toGraphQLError("failed")).toMatchObject({
      message: "failed",
      extensions: { code: "INTERNAL_SERVER_ERROR" },
    });
  });
});
