import { BaseJob, Job } from "@nest-boot/queue";
import { z } from "zod";

import { OtherQueue } from "../other.queue.js";

@Job(OtherQueue, "ping")
export class PingJob extends BaseJob {
  readonly payloadSchema = z.object({});
  readonly resultSchema = z.string();
}
