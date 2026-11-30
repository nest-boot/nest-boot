import { z } from "zod";

import { isWithinJsonDepth } from "../utils/is-within-json-depth.util.js";

const maxDepth = 16;

export const customFieldJsonSchema = z.preprocess((value, ctx) => {
  if (!isWithinJsonDepth(value, maxDepth)) {
    ctx.addIssue({
      code: "custom",
      message: `JSON nesting exceeds ${String(maxDepth)} levels`,
    });
    return z.NEVER;
  }
  return value;
}, z.json());
