import { toZodSchema, type ZodClass } from '@nest-boot/validator';

import { bulkPayloadSchema } from '../schemas/bulk-payload.schema.js';

/**
 * @param dto - DTO used to parse the update input.
 * @returns The selection and strict update input validated on both sides of the queue.
 */
export function bulkUpdatePayloadSchema<T extends object>(dto: ZodClass<T>) {
  return bulkPayloadSchema.extend({ input: toZodSchema(dto).strict() });
}
