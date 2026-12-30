import { z } from 'zod';

export const bulkPayloadSchema = z.strictObject({
  query: z.string().optional(),
  filter: z.record(z.string(), z.unknown()).optional(),
});
export type BulkPayload = z.output<typeof bulkPayloadSchema>;

export type BulkAction<Input> =
  | { type: 'archive' | 'unarchive' | 'delete' }
  | { type: 'update'; input: Input };

export type BulkOperation = BulkAction<unknown>['type'];
