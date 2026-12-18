import { PipeTransform, Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";

/**
 * @param value Value to process.
 * @returns Whether the value is a pipe class or instance.
 */
export function isPipe(
  value: unknown,
): value is PipeTransform | Type<PipeTransform> {
  if (!value) {
    return false;
  }
  if (isFunction(value)) {
    return true;
  }

  return typeof (value as PipeTransform).transform === "function";
}
