import {
  type ArgumentMetadata,
  Inject,
  Injectable,
  Optional,
  type PipeTransform,
} from "@nestjs/common";

import { ZodValidationException } from "../exceptions/zod-validation.exception.js";
import type { ValidatorModuleOptions } from "../interfaces/validator-module-options.interface.js";
import { getZodSchema } from "../schema/utils/get-zod-schema.util.js";
import { MODULE_OPTIONS_TOKEN } from "../validator.constants.js";

/** Validates decorated NestJS handler arguments with their assembled schema. */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  /**
   * Creates a Zod validation pipe.
   * @param options - Exception customization options
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: ValidatorModuleOptions = {},
  ) {}

  /**
   * Validates a handler argument and returns Zod's parsed output.
   * @param value - Incoming handler argument
   * @param metadata - NestJS argument metadata
   * @returns Parsed output, or the original value for an undecorated class
   */
  async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    if (typeof metadata.metatype !== "function") {
      return value;
    }

    const schema = getZodSchema(metadata.metatype);

    if (!schema) {
      return value;
    }

    const result = await schema.safeParseAsync(value);

    if (result.success) {
      return result.data;
    }

    throw (
      this.options.createValidationException?.(result.error, metadata) ??
      new ZodValidationException(result.error)
    );
  }
}
