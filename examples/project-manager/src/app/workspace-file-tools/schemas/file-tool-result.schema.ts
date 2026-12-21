import { FileStatus } from '@nest-boot/file';
import { z } from 'zod';

export const fileToolResultSchema = z.object({
  id: z.string(),
  filename: z.string(),
  alt: z.string().nullish(),
  status: z.enum(FileStatus),
  mimeType: z.string().nullable(),
  size: z.number().nullable(),
  isUsed: z.boolean(),
});
