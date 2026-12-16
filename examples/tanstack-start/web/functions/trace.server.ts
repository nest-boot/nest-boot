import { RequestContext } from "@nest-boot/request-context";

import type { TraceService } from "@/app/trace/services/trace.service.js";
import { TRACE_SERVICE } from "@/app/trace/trace.constants.js";

/** @returns The trace for the active HTTP request, resolved inside the Start handler. */
export function currentTrace() {
  return RequestContext.getOrThrow<TraceService>(TRACE_SERVICE).current();
}
