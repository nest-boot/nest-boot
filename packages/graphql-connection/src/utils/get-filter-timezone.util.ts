import { RequestContext } from "@nest-boot/request-context";

/** @returns A named zone for calendar arithmetic, or a fixed offset in minutes. */
export function getFilterTimezone(): string | number {
  const zone = RequestContext.getTimezone();
  return /^[+-]/.test(zone) ? RequestContext.getTimezoneOffset() : zone;
}
