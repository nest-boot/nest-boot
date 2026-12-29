import { tv, twMerge } from "tailwind-variants";

/** A standalone field or outline button owns its surface, even outside a Card. */
export const controlSurfaceVariants = tv({
  base: "border border-input bg-card shadow-xs",
});

/** Shared minimum height for single-line dropdown choices. */
export const dropdownItemVariants = tv({ base: "min-h-9" });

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
