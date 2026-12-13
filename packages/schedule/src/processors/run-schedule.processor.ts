import { type JobExecution, Processor } from "@nest-boot/queue";
import { UnrecoverableError } from "bullmq";

import { RunScheduleJob } from "../jobs/run-schedule.job.js";
import { ScheduleRegistry } from "../schedule.registry.js";

@Processor(RunScheduleJob)
export class RunScheduleProcessor {
  constructor(private readonly scheduleRegistry: ScheduleRegistry) {}

  async process(job: JobExecution<typeof RunScheduleJob>) {
    const schedule = this.scheduleRegistry.get(job.data.name);
    if (!schedule) {
      throw new UnrecoverableError(
        `No schedule handler for job "${job.data.name}".`,
      );
    }
    await schedule.handler();
  }
}
