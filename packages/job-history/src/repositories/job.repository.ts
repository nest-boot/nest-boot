import { EntityRepository, Repository } from "@nest-boot/database";

import { Job } from "../entities/job.entity.js";
import { JobStatus } from "../enums/job-status.enum.js";
import type { JobEventData } from "../types/job-event-data.type.js";

@Repository(Job)
export class JobRepository extends EntityRepository<Job> {
  /**
   * Inserts a missing job or applies a newer event without replacing omitted fields.
   * @param event - Partial snapshot with both Redis stream ID components.
   */
  async mergeEvent(event: JobEventData): Promise<void> {
    const { lastEventMs, lastEventSeq } = event;
    const values = {
      ...event,
      name: event.name ?? "",
      data: event.data ?? {},
      status: event.status ?? JobStatus.UNKNOWN,
      createdAt: event.createdAt ?? new Date(Number(lastEventMs)),
      returnValue: event.returnValue ?? null,
    };
    // Use the configured ID generator, including custom bigint and text keys.
    const { id } = this.create(values, { persist: false });
    const fields = (Object.keys(event) as (keyof JobEventData)[]).filter(
      (key) => key !== "queue" && key !== "jobId" && event[key] !== undefined,
    );
    await this.createQueryBuilder()
      // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Compare stream IDs and merge the winning event in a single statement.
      .insert({ ...values, id })
      .onConflict(["queue", "jobId"])
      .merge(fields)
      .where({
        $or: [
          { lastEventMs: { $lt: lastEventMs } },
          { lastEventMs, lastEventSeq: { $lt: lastEventSeq } },
        ],
      })
      .execute("run");
  }
}
