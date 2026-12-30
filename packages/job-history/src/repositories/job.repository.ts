import { isDeepStrictEqual } from "node:util";

import { jobAuthorizationHeaders } from "@nest-boot/auth/queue";
import { EntityRepository, Repository } from "@nest-boot/database";
import type { JobData } from "@nest-boot/queue";

import { Job } from "../entities/job.entity.js";
import { JobStatus } from "../enums/job-status.enum.js";
import type { JobEventData } from "../types/job-event-data.type.js";

type JobSnapshot = Pick<Job, "queue" | "jobId" | "name" | "createdAt"> &
  JobData;

@Repository(Job)
export class JobRepository extends EntityRepository<Job> {
  /**
   * @param snapshot - Verified job snapshot from Redis.
   * @returns The matching record, or null if another submission owns the row.
   */
  async saveSnapshot(snapshot: JobSnapshot) {
    // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Concurrent queue events can already own this identity.
    await this.upsert(
      { ...snapshot, status: JobStatus.WAITING, progress: 0 },
      { onConflictFields: ["queue", "jobId"], onConflictAction: "ignore" },
    );
    await this.completeSnapshot(snapshot);
    return await this.findRegistered(snapshot);
  }

  /**
   * @param snapshot - Queue identity and submitter expected by the caller.
   * @returns The matching history record, or null if the snapshot is missing or belongs to another submitter.
   */
  async findRegistered(
    snapshot: Pick<JobSnapshot, "queue" | "jobId" | "name" | "headers">,
  ) {
    const job = await this.findOne(
      {
        queue: snapshot.queue,
        jobId: snapshot.jobId,
        name: snapshot.name,
      },
      { refresh: true },
    );
    return job &&
      isDeepStrictEqual(
        jobAuthorizationHeaders(job.headers ?? {}),
        jobAuthorizationHeaders(snapshot.headers),
      )
      ? job
      : null;
  }

  private async completeSnapshot(snapshot: JobSnapshot) {
    const { queue, jobId, payload, headers, name, createdAt } = snapshot;
    // Late metadata must not roll back an already received progress or terminal event.
    // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Apply metadata atomically only while the first snapshot is missing.
    await this.nativeUpdate(
      { queue, jobId, name: "" },
      { payload, headers, name, createdAt },
    );
  }

  /**
   * Inserts a missing job or applies a newer event without replacing omitted fields.
   * @param event - Partial snapshot with both Redis stream ID components.
   */
  async mergeEvent(event: JobEventData): Promise<void> {
    const { lastEventMs, lastEventSeq } = event;
    const values = {
      ...event,
      name: event.name ?? "",
      payload: event.payload ?? null,
      headers: event.headers ?? null,
      status: event.status ?? JobStatus.UNKNOWN,
      createdAt: event.createdAt ?? new Date(Number(lastEventMs)),
      returnValue: event.returnValue ?? null,
    };
    // QueryBuilder inserts skip the entity’s onCreate hook.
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
    if (event.payload && event.headers && event.name && event.createdAt) {
      await this.completeSnapshot({
        queue: event.queue,
        jobId: event.jobId,
        name: event.name,
        payload: event.payload,
        headers: event.headers,
        createdAt: event.createdAt,
      });
    }
  }
}
