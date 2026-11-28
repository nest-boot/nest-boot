import { BadRequestException, type PipeTransform } from '@nestjs/common';

import { bigintIdSchema } from '../schemas/bigint-id.schema.js';

export class BigintIdPipe implements PipeTransform {
  constructor(private readonly options: { optional?: boolean } = {}) {}

  transform(value: unknown): string | null | undefined {
    if (this.options.optional && value == null) {
      return value === null ? null : undefined;
    }

    const parsed = bigintIdSchema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException('Expected a positive bigint ID');
    }
    return parsed.data;
  }
}
