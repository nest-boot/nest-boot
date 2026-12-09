import ISO6391 from "iso-639-1";
import { z } from "zod";

export const DEFAULT_TIMEZONE = "UTC";
export const DEFAULT_LANGUAGE = "en";

const timezones = new Set([
  DEFAULT_TIMEZONE,
  ...Intl.supportedValuesOf("timeZone"),
]);

export const timezoneSchema = z
  .string()
  .trim()
  .refine((timezone) => timezones.has(timezone), "Invalid time zone");

export const languageSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(
    (language) => ISO6391.validate(language),
    "Invalid ISO 639-1 language",
  );

export const regionalPreferencesSchema = z.object({
  timezone: timezoneSchema.optional(),
  language: languageSchema.optional(),
});
