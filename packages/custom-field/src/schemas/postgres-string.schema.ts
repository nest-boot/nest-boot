/// <reference lib="es2024.string" />

import { z } from "zod";

export const postgresStringSchema = z
  .string()
  .refine(
    (value) => value.isWellFormed() && !value.includes("\0"),
    "String contains a null character or an unpaired surrogate",
  );
