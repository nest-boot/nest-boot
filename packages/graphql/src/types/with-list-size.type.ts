import type { ListSizeFor } from "./list-size-for.type.js";

/** Infer the output from the type callback alone, then check the supplied options. */
export type WithListSize<Options, T> = Options & {
  listSize?: ListSizeFor<NoInfer<T>>;
};
