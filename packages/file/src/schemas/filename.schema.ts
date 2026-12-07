import { z } from "zod";

export const filenameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  // eslint-disable-next-line no-control-regex -- Filenames must not contain control characters or path separators.
  .regex(/^[^\u0000-\u001F\u007F/\\]+$/, "Invalid filename");
