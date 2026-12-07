import { BadRequestException } from "@nestjs/common";
import { GLOBAL_MODULE_METADATA } from "@nestjs/common/constants.js";
import { Test } from "@nestjs/testing";
import { z } from "zod";

import * as publicApi from "./index.js";
import { ZodValidationPipe } from "./pipes/zod-validation.pipe.js";
import { MODULE_OPTIONS_TOKEN } from "./validator.constants.js";
import { ValidatorModule } from "./validator.module.js";

describe("ValidatorModule", () => {
  class EmailDto {
    @publicApi.ZodField(z.email())
    email!: string;
  }

  it("exposes non-global ValidatorModule without exporting internal pipe symbols", () => {
    expect(publicApi.ValidatorModule).toBe(ValidatorModule);
    expect("ZodValidationPipe" in publicApi).toBe(false);
    expect("ZOD_VALIDATION_PIPE_OPTIONS" in publicApi).toBe(false);
    expect(
      Reflect.getMetadata(GLOBAL_MODULE_METADATA, ValidatorModule),
    ).toBeUndefined();
  });

  it("provides normalized default options when imported directly", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ValidatorModule],
    }).compile();

    try {
      expect(moduleRef.get(MODULE_OPTIONS_TOKEN, { strict: false })).toEqual(
        {},
      );
      expect(
        moduleRef.get(ZodValidationPipe, { strict: false }),
      ).toBeInstanceOf(ZodValidationPipe);
    } finally {
      await moduleRef.close();
    }
  });

  it.each(["forRoot", "forRootAsync"] as const)(
    "forwards custom options via %s and rejects duplicate root registration",
    async (mode) => {
      const customError = new BadRequestException(`Custom ${mode} error`);
      const createValidationException = () => customError;
      const registration =
        mode === "forRoot"
          ? ValidatorModule.forRoot({ createValidationException })
          : ValidatorModule.forRootAsync({
              useFactory: () => Promise.resolve({ createValidationException }),
            });

      const moduleRef = await Test.createTestingModule({
        imports: [registration],
      }).compile();

      try {
        expect(moduleRef.get(MODULE_OPTIONS_TOKEN, { strict: false })).toEqual({
          createValidationException,
        });
        await expect(
          moduleRef
            .get(ZodValidationPipe, { strict: false })
            .transform(
              { email: "invalid" },
              { type: "body", metatype: EmailDto },
            ),
        ).rejects.toBe(customError);
      } finally {
        await moduleRef.close();
      }

      await expect(
        Test.createTestingModule({
          imports: [registration, ValidatorModule.forRoot({})],
        }).compile(),
      ).rejects.toThrow(
        "ValidatorModule.forRoot() / forRootAsync() was registered multiple times",
      );
    },
  );
});
