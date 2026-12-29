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
  timezoneOffset: z.int().min(-840).max(840),
});
export type BulkData = z.output<typeof bulkDataSchema>;
