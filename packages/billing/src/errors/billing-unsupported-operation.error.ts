import { BadRequestException } from "@nestjs/common";

/**
 * Thrown when a caller invokes an optional capability that the selected billing driver does not implement.
 */
export class BillingUnsupportedOperationError extends BadRequestException {
  /** Name of the driver rejecting the operation. */
  readonly driver: string;

  /** Capability or method name that was requested. */
  readonly operation: string;

  /**
   * Creates a BillingUnsupportedOperationError instance.
   * @param driver - Identifier of the billing driver.
   * @param operation - Unsupported operation name.
   */
  constructor(driver: string, operation: string) {
    super(
      `Billing driver "${driver}" does not support operation "${operation}".`,
    );
    this.name = "BillingUnsupportedOperationError";
    this.driver = driver;
    this.operation = operation;
  }
}
