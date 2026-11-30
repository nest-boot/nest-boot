/** A serializable, input-free Zod validation error. */
export interface ZodValidationError {
  /** Zod's stable issue code. */
  code: string;
  /** Location of the invalid value within the input. */
  field: (string | number)[];
  /** Human-readable validation message. */
  message: string;
}
