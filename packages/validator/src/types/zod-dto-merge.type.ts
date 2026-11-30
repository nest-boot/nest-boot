import type { ZodDtoData } from "./zod-dto-data.type.js";

/** Merges DTO data properties, with properties from the second DTO winning. */
export type ZodDtoMerge<First extends object, Second extends object> = {
  [Key in keyof (Omit<ZodDtoData<First>, keyof ZodDtoData<Second>> &
    ZodDtoData<Second>)]: (Omit<ZodDtoData<First>, keyof ZodDtoData<Second>> &
    ZodDtoData<Second>)[Key];
};
