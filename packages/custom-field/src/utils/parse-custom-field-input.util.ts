import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

/**
 * @param schema - Schema for the supplied public input.
 * @param value - Submitted input.
 * @returns Validated data or a client-facing validation error.
 */
export function parseCustomFieldInput<T>(
  schema: z.ZodType<T>,
  value: unknown,
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new BadRequestException(
      result.error.issues.map((i) => i.message).join(", "),
    );
  }
  return result.data;
}
