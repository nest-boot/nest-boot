import type { MiddlewareOrder } from "@nest-boot/middleware";

/** Order request-context middleware relative to other registered names. */
export type RequestContextMiddlewareOptions = MiddlewareOrder<string>;
