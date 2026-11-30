import type { z } from "zod";

import type { ZodFieldSchema } from "./zod-field-schema.type.js";

/** Lazily creates the Zod schema for a decorated property. */
export type ZodFieldSchemaFactory = (zod: typeof z) => ZodFieldSchema;
