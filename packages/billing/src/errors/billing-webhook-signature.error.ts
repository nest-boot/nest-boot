import { UnauthorizedException } from "@nestjs/common";

/**
 * Thrown when an incoming webhook payload fails signature or authenticity verification.
 */
export class BillingWebhookSignatureError extends UnauthorizedException {
  /** Name of the driver that failed verification. */
  readonly driver: string;

  /**
   * Creates a BillingWebhookSignatureError instance.
   * @param driver - Identifier of the billing driver.
   * @param reason - Optional human-readable verification failure detail.
   */
  constructor(driver: string, reason?: string) {
    super(
      reason
        ? `Invalid webhook signature for driver "${driver}": ${reason}`
        : `Invalid webhook signature for driver "${driver}".`,
    );
    this.name = "BillingWebhookSignatureError";
    this.driver = driver;
  }
}
