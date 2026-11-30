/** Extracts data properties from a DTO, excluding instance methods. */
export type ZodDtoData<T extends object> = {
  [Key in keyof T as Key extends string
    ? [NonNullable<T[Key]>] extends [never]
      ? Key
      : NonNullable<T[Key]> extends (...args: never[]) => unknown
        ? never
        : Key
    : never]: T[Key];
};
