import { Readable } from "node:stream";

import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";

import type { BillingWebhookService } from "../services/billing-webhook.service.js";
import { BillingWebhookController } from "./billing-webhook.controller.js";

class TestWebhookController extends BillingWebhookController {}

/**
 * Creates a readable stream request stub with custom headers.
 * @param chunks - Stream payload chunks.
 * @param headers - Simulated lowercase HTTP headers.
 * @returns Readable stream augmented with `headers`.
 */
function createMockStreamRequest(
  chunks: readonly (Buffer | string)[],
  headers: Record<string, string> = {},
) {
  const stream = Readable.from(chunks);
  return Object.assign(stream, { headers });
}

describe("BillingWebhookController", () => {
  it("passes pre-buffered rawBody within maxBodyBytes to BillingWebhookService", async () => {
    const receiveWebhook = vi.fn().mockResolvedValue({ enqueued: 2 });
    const controller = new TestWebhookController(
      { receiveWebhook } as unknown as BillingWebhookService,
      1024,
    );

    const payload = Buffer.from('{"id":"evt_1"}', "utf8");
    const result = await controller.handleWebhook("stripe", {
      rawBody: payload,
      headers: { "stripe-signature": "t=1,v1=abc" },
    } as never);

    expect(result).toEqual({ received: true, enqueued: 2 });
    expect(receiveWebhook).toHaveBeenCalledWith("stripe", payload, {
      "stripe-signature": "t=1,v1=abc",
    });
  });

  it("rejects requests whose Content-Length header exceeds maxBodyBytes with 413", async () => {
    const receiveWebhook = vi.fn();
    const controller = new TestWebhookController(
      { receiveWebhook } as unknown as BillingWebhookService,
      64,
    );

    await expect(
      controller.handleWebhook("stripe", {
        rawBody: Buffer.from("small"),
        headers: { "content-length": "128" },
      } as never),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
    expect(receiveWebhook).not.toHaveBeenCalled();
  });

  it("aborts chunked stream reads immediately when cumulative bytes exceed maxBodyBytes", async () => {
    const receiveWebhook = vi.fn();
    const controller = new TestWebhookController(
      { receiveWebhook } as unknown as BillingWebhookService,
      16,
    );

    const req = createMockStreamRequest([
      Buffer.from("0123456789"),
      Buffer.from("abcdef0123"),
    ]);

    await expect(
      controller.handleWebhook("stripe", req as never),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
    expect(receiveWebhook).not.toHaveBeenCalled();
  });

  it("rejects when rawBody is missing and stream is already consumed", async () => {
    const controller = new TestWebhookController(
      { receiveWebhook: vi.fn() } as unknown as BillingWebhookService,
      1024,
    );

    await expect(
      controller.handleWebhook("stripe", {
        body: { parsed: true },
        readable: false,
        readableEnded: true,
        headers: {},
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
