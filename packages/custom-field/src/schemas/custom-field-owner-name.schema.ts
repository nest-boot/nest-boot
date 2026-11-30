import { z } from "zod";

export const customFieldOwnerNameSchema = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_]*$/);
