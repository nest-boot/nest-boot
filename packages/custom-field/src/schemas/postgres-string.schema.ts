import { z } from "zod";

import { isPostgresString } from "../utils/is-postgres-string.util.js";

export const postgresStringSchema = z
  .string()
  .refine(
    isPostgresString,
    "String contains a null character or an unpaired surrogate",
  );
