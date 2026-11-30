import type { Equal } from "./equal.type.js";
import type { IsAny } from "./is-any.type.js";
import type { ProcessorMethod } from "./processor-method.type.js";

export type MethodError<F, J, R, M extends string> = F extends (
  ...args: any[]
) => any
  ? Equal<Parameters<F>[0], J> extends true
    ? IsAny<Awaited<ReturnType<F>>> extends true
      ? `${M} must not return any`
      : ReturnType<F> extends Promise<R>
        ? F extends ProcessorMethod<J, R>
          ? never
          : `${M} must accept optional string token and AbortSignal without additional required parameters`
        : `${M} must return a Promise matching its result schema`
    : `${M} must accept its job's Job type`
  : `${M} must be a method`;
