import {
  type JobContext,
  Processor,
  UnrecoverableError,
} from "@nest-boot/queue";

import { RunScheduleJob } from "../jobs/run-schedule.job.js";
import { ScheduleRegistry } from "../schedule.registry.js";

@Processor(RunScheduleJob)
export class RunScheduleProcessor {
  constructor(private readonly scheduleRegistry: ScheduleRegistry) {}

  async process(job: JobContext<typeof RunScheduleJob>) {
    const schedule = this.scheduleRegistry.get(job.payload.name);
    if (!schedule) {
      throw new UnrecoverableError(
        `No schedule handler for job "${job.payload.name}".`,
      );
    }
    await schedule.handler();
  }
}
