import { BadRequestException } from "@nestjs/common";

/**
 * Thrown when a workspace lacks enough active Credits to satisfy a strict balance check or deduction.
 */
export class BillingInsufficientCreditsError extends BadRequestException {
  /** Required atomic credit amount. */
  readonly required: bigint;

  /** Available non-expired atomic credit amount. */
  readonly available: bigint;

  /**
   * Creates a BillingInsufficientCreditsError instance.
   * @param required - Requested atomic credit amount.
   * @param available - Currently available atomic credit amount.
   */
  constructor(required: bigint, available: bigint) {
    super(
      `Insufficient workspace credits: required ${required.toString()}, available ${available.toString()}.`,
    );
    this.name = "BillingInsufficientCreditsError";
    this.required = required;
    this.available = available;
  }
}
