import type { ProcessMethodName } from "../types/process-method-name.type.js";

/**
 * Applies the same capitalization rule as ProcessMethodName.
 * @param name - Original BullMQ job name.
 * @returns Processor method name.
 */
export function getProcessMethodName<N extends string>(
  name: N,
): ProcessMethodName<N> {
  return `process${name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")}` as ProcessMethodName<N>;
}
