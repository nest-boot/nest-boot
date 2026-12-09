import type { LoggerService } from "@nestjs/common";
import type { Bindings } from "pino";
import { expectTypeOf } from "vitest";

import type { Logger } from "./logger.js";

/**
 * Compile-time signature checks for `Logger` method overloads and `LoggerService` compatibility.
 * @param logger - Logger instance under type check.
 * @param optionalBindings - Optional structured bindings union (`Bindings | undefined`).
 * @param optionalError - Optional error union (`Error | undefined`).
 * @param optionalContext - Optional context override union (`string | undefined`).
 */
export function verifyLoggerCallSignatures(
  logger: Logger,
  optionalBindings?: Bindings,
  optionalError?: Error,
  optionalContext?: string,
): void {
  expectTypeOf(logger).toExtend<LoggerService>();

  logger.verbose("trace message");
  logger.verbose("trace message", "TraceContext");
  logger.verbose("trace message", { step: 1 });
  logger.verbose("trace message", { step: 1 }, "TraceContext");
  logger.verbose("trace message", new Error("trace cause"));
  logger.verbose("trace message", optionalBindings, optionalContext);

  logger.debug("debug message");
  logger.debug("debug message", "DebugContext");
  logger.debug("debug message", { queryMs: 12 });
  logger.debug("debug message", optionalBindings, optionalContext);

  logger.log("Order created");
  logger.log("Order created", "OrderService");
  logger.log("Order created", { orderId: "ord_1", totalCents: 2500 });
  logger.log("Order created", { orderId: "ord_1" }, "OrderService");
  logger.log("Order created", optionalBindings, optionalContext);
  logger.log("Order created", optionalError, optionalContext);

  logger.warn("Webhook timed out");
  logger.warn("Webhook timed out", new Error("ETIMEDOUT"));
  logger.warn("Webhook timed out", { attempt: 2 }, "WebhookService");
  logger.warn("Webhook timed out", optionalError, optionalContext);
  logger.warn("Webhook timed out", optionalBindings, optionalContext);

  const err = new Error("Payment declined");
  logger.error("Charge failed");
  logger.error(err);
  logger.error("Charge failed", err.stack);
  logger.error("Charge failed", err.stack, "PaymentService");
  logger.error("Charge failed", err);
  logger.error("Charge failed", { err, invoiceId: "inv_1" });
  logger.error("Charge failed", { err, invoiceId: "inv_1" }, "PaymentService");
  logger.error(
    "Charge failed",
    err.stack,
    { invoiceId: "inv_1" },
    "PaymentService",
  );
  logger.error("Charge failed", optionalBindings, err.stack, optionalContext);
  logger.error("Charge failed", err.stack, optionalBindings, optionalContext);
  logger.error("Charge failed", optionalError, err.stack, optionalContext);

  logger.assign({ workspaceId: "ws_1" });

  // @ts-expect-error Pino-ordered (bindings, message) must be rejected on log()
  logger.log({ orderId: "ord_1" }, "Order created");

  // @ts-expect-error Pino-ordered (bindings, message) must be rejected on warn()
  logger.warn({ attempt: 2 }, "Webhook timed out");

  // @ts-expect-error Pino-ordered (bindings, message) must be rejected on error()
  logger.error({ err }, "Charge failed");

  // @ts-expect-error Primitive second argument other than string context must be rejected
  logger.log("Order created", 123);

  // @ts-expect-error Non-string trailing context argument must be rejected
  logger.log("Order created", { orderId: "ord_1" }, 123);

  // @ts-expect-error Logger implements Nest LoggerService and does not expose .info()
  logger.info("Order created");
}
