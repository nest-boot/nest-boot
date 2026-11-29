import { BadRequestException, type PipeTransform } from '@nestjs/common';

import { uuidIdSchema } from '../schemas/uuid-id.schema.js';

export class UuidIdPipe implements PipeTransform {
  constructor(private readonly options: { optional?: boolean } = {}) {}

  transform(value: unknown): string | null | undefined {
    if (this.options.optional && value == null) {
      return value === null ? null : undefined;
    }

    const parsed = uuidIdSchema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException('Expected a UUID');
    }
    return parsed.data;
  }
}
