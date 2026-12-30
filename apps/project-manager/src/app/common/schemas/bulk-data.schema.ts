import { z } from 'zod';

export const bulkDataSchema = z.object({
  workspaceId: z.string().min(1),
  memberId: z.string().min(1).optional(),
  grants: z.array(
    z.object({
      subject: z.string().min(1),
      operation: z.enum(['read', 'update', 'delete', 'manage']),
    }),
  ),
  query: z.string().optional(),
  filter: z.record(z.string(), z.unknown()).optional(),
  timezone: z.string().min(1).optional(),
  // Jobs submitted before named timezones carry only a minute offset.
  timezoneOffset: z.int().min(-840).max(840).optional(),
});
export type BulkData = z.output<typeof bulkDataSchema>;
