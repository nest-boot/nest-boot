import { Processor } from "@nest-boot/queue";

import { PingJob } from "./jobs/ping.job.js";

@Processor(PingJob)
export class PingProcessor {
  async process(): Promise<string> {
    await Promise.resolve();
    return "pong";
  }
}
