import { z } from "zod";

import {
  CUSTOM_FIELD_JSON_DEPTH_ERROR,
  CUSTOM_FIELD_MAX_JSON_DEPTH,
} from "../custom-field.constants.js";
import { isWithinJsonDepth } from "../utils/is-within-json-depth.util.js";

export const customFieldJsonSchema = z.preprocess((value, ctx) => {
  if (!isWithinJsonDepth(value, CUSTOM_FIELD_MAX_JSON_DEPTH)) {
    ctx.addIssue({
      code: "custom",
      message: CUSTOM_FIELD_JSON_DEPTH_ERROR,
    });
    return z.NEVER;
  }
  return value;
}, z.json());
