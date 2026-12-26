import { z } from 'zod';

export const toolPaginationSchema = z.strictObject({
  first: z.number().int().min(1).max(25).default(10),
  after: z.string().min(1).max(2000).optional(),
});
