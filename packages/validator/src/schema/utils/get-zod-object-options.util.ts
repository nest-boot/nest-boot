import type { ZodClass } from "../../interfaces/zod-class.interface.js";
import type { ZodObjectOptions } from "../../interfaces/zod-object-options.interface.js";
import { optionsByClass } from "../constants/metadata.constants.js";

/**
 * Returns object options collected from the class metadata.
 * @param target - Object that receives the configuration.
 * @returns Object options collected from the class metadata.
 */
export function getZodObjectOptions(
  target: ZodClass,
): Readonly<ZodObjectOptions>[] {
  const classes: ZodClass[] = [];
  let current: object | null = target;

  while (typeof current === "function" && current !== Function.prototype) {
    classes.unshift(current as ZodClass);
    current = Object.getPrototypeOf(current) as object | null;
  }

  return classes.flatMap((constructor) => {
    const options = optionsByClass.get(constructor);
    return options ? [options] : [];
  });
}
