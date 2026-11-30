import type { ZodOptional, ZodType } from "zod";

import type { ZodDtoData } from "./zod-dto-data.type.js";

/** Maps DTO data properties to their statically inferred Zod field types. */
export type ZodDtoShape<T extends object> = {
  [Key in Extract<keyof ZodDtoData<T>, string>]-?: Pick<
    ZodDtoData<T>,
    Key
  > extends Required<Pick<ZodDtoData<T>, Key>>
    ? ZodType<ZodDtoData<T>[Key]>
    : ZodOptional<ZodType<Exclude<ZodDtoData<T>[Key], undefined>>>;
};
