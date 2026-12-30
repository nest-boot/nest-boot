import {
  EntityManager,
  type FilterQuery,
  TransactionContext,
} from "@mikro-orm/core";
import type { JobContext } from "@nest-boot/queue";
import { Injectable } from "@nestjs/common";
import { pick } from "lodash-es";

import { Job as JobEntity } from "../entities/job.entity.js";
import type { SyncJob } from "../jobs/sync.job.js";
import { JobRepository } from "../repositories/job.repository.js";
import type { JobEventData } from "../types/job-event-data.type.js";

/** Persists job history and removes expired records. */
@Injectable()
export class JobHistoryService {
  constructor(
    private readonly em: EntityManager,
    private readonly jobRepository: JobRepository,
  ) {}

  /**
   * Deletes records inactive for 30 days, falling back to their creation time.
   */
  async cleanup() {
    await this.runInSystemSession(() => this.deleteExpiredJobs());
  }

  private async deleteExpiredJobs() {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const where: FilterQuery<JobEntity> = {
      $or: [
        { lastEventMs: { $gt: 0n, $lt: BigInt(cutoff) } },
        { lastEventMs: 0n, createdAt: { $lt: new Date(cutoff) } },
      ],
    };
    let lastId: string | undefined;
    while (true) {
      const rows = await this.jobRepository.find(
        { $and: [where, ...(lastId ? [{ id: { $gt: lastId } }] : [])] },
        {
          fields: ["id"],
          orderBy: { id: "asc" },
          limit: 1000,
          disableIdentityMap: true,
        },
      );
      if (!rows.length) {
        return;
      }
      lastId = rows[rows.length - 1].id;
      // eslint-disable-next-line nest-boot/database-prefer-unit-of-work -- Recheck expiry atomically so a concurrent refresh prevents deletion.
      await this.jobRepository.nativeDelete({
        $and: [where, { id: { $in: rows.map(({ id }) => id) } }],
      });
    }
  }

  /**
   * Inserts new history and applies only strictly newer events.
   * @param event - Deduplicated job event and snapshot.
   */
  async sync(event: JobContext<typeof SyncJob>["payload"]) {
    await this.runInSystemSession(() => this.applyEvent(event));
  }

  private async applyEvent(event: JobContext<typeof SyncJob>["payload"]) {
    const { eventId, snapshot } = event;
    const [ms, seq] = eventId.split("-");
    const data: JobEventData = {
      ...pick(snapshot, [
        "queue",
        "jobId",
        "name",
        "payload",
        "headers",
        "status",
        "progress",
        "returnValue",
        "failedReason",
      ]),
      lastEventMs: BigInt(ms),
      lastEventSeq: BigInt(seq),
    };
    if (snapshot.createdAt !== undefined) {
      data.createdAt = new Date(snapshot.createdAt);
    }
    for (const field of ["startedAt", "finishedAt"] as const) {
      const timestamp = snapshot[field];
      if (timestamp !== undefined) {
        data[field] = timestamp === null ? null : new Date(timestamp);
      }
    }
    await this.jobRepository.mergeEvent(data);
  }

  private runInSystemSession(work: () => Promise<void>) {
    // History must outlive the caller's transaction and use the database system role.
    // Bind the fork for repository calls without opening a transaction around a cleanup scan.
    const system = this.em.fork({ disableContextResolution: true });
    return TransactionContext.create(system, work);
  }
}
