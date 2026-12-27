import { twMerge } from "tailwind-variants";

export type DataAttributes = {
  [key: `data-${string}`]: string | undefined;
};

/** Defer state-dependent classes until Base UI supplies the current state. */
export function mergeClassName<State>(
  base: string,
  className: string | ((state: State) => string | undefined) | undefined,
  override?: string,
) {
  return typeof className === "function"
    ? (state: State) => twMerge(base, className(state), override)
    : twMerge(base, className, override);
}
