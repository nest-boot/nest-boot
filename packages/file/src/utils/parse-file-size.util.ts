import bytes from "bytes";

/**
 * Parses a configured upload size using binary units.
 * @param value - Byte count or a size string such as "1.5MB".
 * @returns The size in bytes.
 */
export function parseFileSize(value: number | string): number {
  // bytes falls back to parseInt for unknown units, so validate the full input first.
  const size =
    typeof value === "string" &&
    /^(?:\d+b?|\d+(?:\.\d+)? *(?:kb|mb|gb|tb|pb))$/i.test(value.trim())
      ? bytes.parse(value.trim())
      : value;
  if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 1) {
    throw new Error(
      "File size must be a positive byte count or a size such as 5MB",
    );
  }
  return size;
}
