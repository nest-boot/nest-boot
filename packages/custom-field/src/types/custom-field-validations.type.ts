import { z } from "zod";

import type { rules } from "../schemas/custom-field-validations.schema.js";

export type CustomFieldValidations = z.infer<typeof rules>;
