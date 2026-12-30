import { z } from 'zod';

export const userBulkPayloadSchema = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(100),
});
