import { z } from "zod";

/** Validates Gregorian calendar dates in YYYY-MM-DD format with years 0001–9999. */
export const calendarDateSchema = z.iso
  .date()
  .refine((value) => !value.startsWith("0000-"));
