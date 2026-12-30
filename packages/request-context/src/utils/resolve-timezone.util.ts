/**
 * @param value - Requested timezone name or fixed ISO offset.
 * @returns A supported timezone, falling back to the runtime timezone.
 */
export function resolveTimezone(value?: string): string {
  if (typeof value === "string" && value) {
    try {
      const resolved = Intl.DateTimeFormat("en", {
        timeZone: value,
      }).resolvedOptions().timeZone;
      // Resolve legacy ICU abbreviations before passing them to calendar libraries.
      return value.includes("/") ? value : resolved;
    } catch (error) {
      if (!(error instanceof RangeError)) {
        throw error;
      }
    }
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
