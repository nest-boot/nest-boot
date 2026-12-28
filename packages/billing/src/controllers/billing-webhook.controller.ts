import type { IncomingMessage } from "node:http";

import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
} from "@nestjs/common";

import {
  BILLING_WEBHOOK_MAX_BODY_BYTES,
  DEFAULT_MAX_BILLING_WEBHOOK_BODY_BYTES,
} from "../billing.constants.js";
import { BillingWebhookService } from "../services/billing-webhook.service.js";

interface RawBodyRequest extends IncomingMessage {
  rawBody?: Buffer;
  body?: unknown;
}

/**
 * Receives incoming payment provider webhooks (`POST /billing/webhooks/:driver`),
 * extracts the unparsed raw request body under a strict byte ceiling for cryptographic
 * signature verification, and enqueues normalized events on the `billing` BullMQ queue.
 */
@Controller()
export abstract class BillingWebhookController {
  private readonly maxBodyBytes: number;

  /**
   * Creates a BillingWebhookController instance.
   * @param billingWebhookService - Billing webhook verification and enqueueing service.
   * @param maxBodyBytes - Maximum accepted raw webhook payload size in bytes.
   */
  constructor(
    private readonly billingWebhookService: BillingWebhookService,
    @Optional()
    @Inject(BILLING_WEBHOOK_MAX_BODY_BYTES)
    maxBodyBytes: number = DEFAULT_MAX_BILLING_WEBHOOK_BODY_BYTES,
  ) {
    this.maxBodyBytes = maxBodyBytes;
  }

  /**
   * Verifies and enqueues an incoming webhook for `:driver`.
   * @param driver - Billing driver route parameter (such as `stripe` or `waffo-pancake`).
   * @param request - Incoming HTTP request carrying `rawBody` or unconsumed stream.
   * @returns Acknowledgement payload with the number of enqueued domain events.
   * @throws {BadRequestException} When the raw request body is unavailable for signature verification.
   * @throws {PayloadTooLargeException} When the webhook payload exceeds `maxBodyBytes`.
   */
  @Post(":driver")
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param("driver") driver: string,
    @Req() request: RawBodyRequest,
  ): Promise<{ received: true; enqueued: number }> {
    const rawBody = await this.extractRawBody(request);
    const { enqueued } = await this.billingWebhookService.receiveWebhook(
      driver,
      rawBody,
      request.headers,
    );
    return { received: true, enqueued };
  }

  private async extractRawBody(request: RawBodyRequest): Promise<Buffer> {
    const rawContentLength = request.headers["content-length"];
    const contentLengthHeader = Array.isArray(rawContentLength)
      ? rawContentLength[0]
      : rawContentLength;
    if (contentLengthHeader !== undefined) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > this.maxBodyBytes) {
        throw this.createPayloadTooLargeError();
      }
    }

    if (Buffer.isBuffer(request.rawBody)) {
      this.assertWithinByteCap(request.rawBody.byteLength);
      return request.rawBody;
    }
    if (Buffer.isBuffer(request.body)) {
      this.assertWithinByteCap(request.body.byteLength);
      return request.body;
    }
    if (typeof request.body === "string") {
      const buf = Buffer.from(request.body, "utf8");
      this.assertWithinByteCap(buf.byteLength);
      return buf;
    }
    if (request.readable && !request.readableEnded) {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      for await (const chunk of request) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
        totalBytes += buf.byteLength;
        if (totalBytes > this.maxBodyBytes) {
          request.resume();
          throw this.createPayloadTooLargeError();
        }
        chunks.push(buf);
      }
      if (chunks.length > 0) {
        return Buffer.concat(chunks, totalBytes);
      }
    }
    throw new BadRequestException(
      "Raw request body is required for webhook signature verification. Enable `rawBody: true` on NestFactory.create() or pass an unparsed Buffer.",
    );
  }

  private assertWithinByteCap(byteLength: number): void {
    if (byteLength > this.maxBodyBytes) {
      throw this.createPayloadTooLargeError();
    }
  }

  private createPayloadTooLargeError(): PayloadTooLargeException {
    return new PayloadTooLargeException(
      `Webhook payload exceeds maximum allowed size of ${String(this.maxBodyBytes)} bytes.`,
    );
  }
}
