import { RequestContext } from "@nest-boot/request-context";

/** @returns UTC minus the current context's local time in minutes. */
export function getTimezoneOffset(): number {
  return RequestContext.getTimezoneOffset();
}
