import { z } from "zod";

import {
  URL_IDENTIFIER_MAX_LENGTH,
  URL_IDENTIFIER_MIN_LENGTH,
  URL_IDENTIFIER_PATTERN,
} from "../utils/url-identifier-check-expression.util.js";

/** Trims and validates a lowercase workspace slug. */
export const urlIdentifierSchema = z
  .string()
  .trim()
  .min(URL_IDENTIFIER_MIN_LENGTH)
  .max(URL_IDENTIFIER_MAX_LENGTH)
  .regex(new RegExp(URL_IDENTIFIER_PATTERN));
