import { BadRequestException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import { ZodField, ZodValidationException } from "../index.js";
import { MODULE_OPTIONS_TOKEN } from "../validator.constants.js";
import { ZodValidationPipe } from "./zod-validation.pipe.js";

describe("ZodValidationPipe", () => {
  class UserDto {
    @ZodField(z.email())
    email!: string;
  }

  it("can be constructed through Nest dependency injection with default or explicit options", async () => {
    const defaultModule = await Test.createTestingModule({
      providers: [ZodValidationPipe],
    }).compile();
    try {
      expect(defaultModule.get(ZodValidationPipe)).toBeInstanceOf(
        ZodValidationPipe,
      );
    } finally {
      await defaultModule.close();
    }

    const customError = new BadRequestException("Injected error");
    const configuredModule = await Test.createTestingModule({
      providers: [
        ZodValidationPipe,
        {
          provide: MODULE_OPTIONS_TOKEN,
          useValue: {
            createValidationException: () => customError,
          },
        },
      ],
    }).compile();
    try {
      await expect(
        configuredModule
          .get(ZodValidationPipe)
          .transform({ email: "invalid" }, { type: "body", metatype: UserDto }),
      ).rejects.toBe(customError);
    } finally {
      await configuredModule.close();
    }
  });

  it("parses decorated DTOs and passes unregistered values through", async () => {
    class QueryDto {
      @ZodField((z) => z.coerce.number().int().positive())
      page!: number;
    }
    class PlainDto {}
    const pipe = new ZodValidationPipe();
    await expect(
      pipe.transform({ page: "2" }, { type: "query", metatype: QueryDto }),
    ).resolves.toEqual({ page: 2 });
    await expect(
      pipe.transform({ untouched: true }, { type: "body", metatype: PlainDto }),
    ).resolves.toEqual({ untouched: true });
    await expect(
      pipe.transform({ untouched: true }, { type: "custom" }),
    ).resolves.toEqual({ untouched: true });
  });

  it("supports async Zod refinements", async () => {
    class AsyncDto {
      @ZodField((z) =>
        z
          .string()
          .refine(async (value) => await Promise.resolve(value === "valid")),
      )
      value!: string;
    }
    const pipe = new ZodValidationPipe();
    await expect(
      pipe.transform({ value: "valid" }, { type: "body", metatype: AsyncDto }),
    ).resolves.toEqual({ value: "valid" });
  });

  it("throws a sanitized ZodValidationException by default and serializes symbol paths", async () => {
    const pipe = new ZodValidationPipe();
    try {
      await pipe.transform(
        { email: "private invalid value" },
        { type: "body", metatype: UserDto },
      );
      throw new Error("Expected validation to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ZodValidationException);
      const exception = error as ZodValidationException;
      expect(exception.getZodError()).toBeInstanceOf(z.ZodError);
      expect(exception.getResponse()).toEqual({
        statusCode: 400,
        message: "Validation failed",
        error: "Bad Request",
        validationErrors: [
          {
            code: "invalid_format",
            field: ["email"],
            message: "Invalid email address",
          },
        ],
      });
      expect(JSON.stringify(exception.getResponse())).not.toContain(
        "private invalid value",
      );
    }

    const symbolException = new ZodValidationException(
      new z.ZodError([
        {
          code: "custom",
          path: [Symbol("field")],
          message: "Invalid field",
        },
      ]),
    );
    expect(symbolException.getResponse()).toMatchObject({
      validationErrors: [
        {
          code: "custom",
          field: ["Symbol(field)"],
          message: "Invalid field",
        },
      ],
    });
  });
});
