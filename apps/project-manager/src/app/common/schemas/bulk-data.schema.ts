import { z } from 'zod';

export const bulkDataSchema = z.strictObject({
  query: z.string().optional(),
  filter: z.record(z.string(), z.unknown()).optional(),
});
export type BulkData = z.output<typeof bulkDataSchema>;
