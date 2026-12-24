import { Readable } from "node:stream";

import {
  BadRequestException,
  Controller,
  PayloadTooLargeException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { describe, expect, it, vi } from "vitest";

import { BILLING_WEBHOOK_MAX_BODY_BYTES } from "../billing.constants.js";
import { BillingWebhookService } from "../services/billing-webhook.service.js";
import { BillingWebhookController } from "./billing-webhook.controller.js";

@Controller("billing/webhooks")
class TestBillingWebhookController extends BillingWebhookController {}

describe("BillingWebhookController", () => {
  const createController = async (maxBodyBytes = 32) => {
    const receiveWebhook = vi.fn().mockResolvedValue({ enqueued: 1 });
    const moduleRef = await Test.createTestingModule({
      controllers: [TestBillingWebhookController],
      providers: [
        {
          provide: BillingWebhookService,
          useValue: { receiveWebhook },
        },
        {
          provide: BILLING_WEBHOOK_MAX_BODY_BYTES,
          useValue: maxBodyBytes,
        },
      ],
    }).compile();

    return {
      controller: moduleRef.get(TestBillingWebhookController),
      receiveWebhook,
      moduleRef,
    };
  };

  it("extracts raw bytes from Buffer body, string body, or Readable stream and enforces byte caps", async () => {
    const { controller, receiveWebhook, moduleRef } =
      await createController(16);

    try {
      // 1. Buffer body
      const resBuf = await controller.handleWebhook("stripe", {
        headers: {},
        body: Buffer.from('{"ok":1}', "utf8"),
      } as never);
      expect(resBuf).toEqual({ received: true, enqueued: 1 });
      expect(receiveWebhook).toHaveBeenLastCalledWith(
        "stripe",
        Buffer.from('{"ok":1}', "utf8"),
        {},
      );

      // 2. String body
      await controller.handleWebhook("stripe", {
        headers: {},
        body: '{"ok":2}',
      } as never);
      expect(receiveWebhook).toHaveBeenLastCalledWith(
        "stripe",
        Buffer.from('{"ok":2}', "utf8"),
        {},
      );

      // 3. Unconsumed Readable stream (Buffer & string chunks)
      const streamReq = Readable.from([
        Buffer.from('{"a":'),
        "1}",
      ]) as Readable & {
        headers: Record<string, string>;
      };
      streamReq.headers = {};
      await controller.handleWebhook("waffo-pancake", streamReq as never);
      expect(receiveWebhook).toHaveBeenLastCalledWith(
        "waffo-pancake",
        Buffer.from('{"a":1}', "utf8"),
        {},
      );

      // 4. Oversized Readable stream -> PayloadTooLargeException
      const hugeStream = Readable.from([
        "0123456789",
        "0123456789",
      ]) as Readable & {
        headers: Record<string, string>;
      };
      hugeStream.headers = {};
      await expect(
        controller.handleWebhook("stripe", hugeStream as never),
      ).rejects.toBeInstanceOf(PayloadTooLargeException);

      // 5. Array Content-Length header exceeding cap -> PayloadTooLargeException
      await expect(
        controller.handleWebhook("stripe", {
          headers: { "content-length": ["64"] },
          rawBody: Buffer.from("{}"),
        } as never),
      ).rejects.toBeInstanceOf(PayloadTooLargeException);

      // 6.Oversized Buffer rawBody without content-length -> PayloadTooLargeException
      await expect(
        controller.handleWebhook("stripe", {
          headers: {},
          rawBody: Buffer.alloc(32, 1),
        } as never),
      ).rejects.toBeInstanceOf(PayloadTooLargeException);

      // 7. Missing rawBody, body, and readable stream -> BadRequestException
      await expect(
        controller.handleWebhook("stripe", {
          headers: {},
          body: { parsedJson: true },
          readable: false,
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    } finally {
      await moduleRef.close();
    }
  });
});
