import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { EmailsQueue } from "../emails.queue.js";

@Job(EmailsQueue, "email")
export class EmailJob extends BaseJob {
  readonly payloadSchema = z.object({
    delay: z.number().optional(),
    userId: z.string().optional(),
  });
  readonly resultSchema = z.string();
}
