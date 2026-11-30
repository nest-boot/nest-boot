import type { ZodClass } from "../interfaces/zod-class.interface.js";

/** Creates the Nest mapped class wrapped by a Zod-aware mapped-type helper. */
export type ZodMappedTypeFactory<
  Source extends object,
  Result extends object,
  Arguments extends unknown[] = [],
> = (source: ZodClass<Source>, ...arguments_: Arguments) => ZodClass<Result>;
