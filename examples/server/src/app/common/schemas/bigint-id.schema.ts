import { z } from 'zod';

export const bigintIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/)
  .refine((id) => id.length < 19 || id <= '9223372036854775807', {
    error: 'ID must fit in a PostgreSQL bigint',
  });
