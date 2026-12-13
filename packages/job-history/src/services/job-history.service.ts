import {
  type EntityData,
  type FilterQuery,
  TransactionContext,
} from "@mikro-orm/core";
import type { JobExecution } from "@nest-boot/queue";
import { Injectable } from "@nestjs/common";
import { pick } from "lodash-es";

import { Job as JobEntity } from "../entities/job.entity.js";
import { JobStatus } from "../enums/job-status.enum.js";
import type { SyncJob } from "../jobs/sync.job.js";
import { JobRepository } from "../repositories/job.repository.js";

/** Persists job history and removes expired records. */
@Injectable()
export class JobHistoryService {
  constructor(private readonly jobRepository: JobRepository) {}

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
      // Recheck eligibility so a concurrent event cannot delete a refreshed job.
      await this.jobRepository.nativeDelete({
        $and: [where, { id: { $in: rows.map(({ id }) => id) } }],
      });
    }
  }

  /**
   * Inserts new history and applies only strictly newer events.
   * @param event - Deduplicated job event and snapshot.
   */
  async sync(event: JobExecution<typeof SyncJob>["data"]) {
    await this.runInSystemSession(() => this.applyEvent(event));
  }

  private async applyEvent(event: JobExecution<typeof SyncJob>["data"]) {
    const { eventId, data: snapshot } = event;
    const [ms, seq] = eventId.split("-");
    const data: EntityData<JobEntity> = {
      ...pick(snapshot, [
        "queue",
        "jobId",
        "name",
        "data",
        "status",
        "progress",
        "returnValue",
        "failedReason",
      ]),
      lastEventMs: BigInt(ms),
      lastEventSeq: BigInt(seq),
    };
    for (const field of ["createdAt", "startedAt", "finishedAt"] as const) {
      const timestamp = snapshot[field];
      if (timestamp !== undefined) {
        data[field] = timestamp === null ? null : new Date(timestamp);
      }
    }
    // A concurrent insert must never overwrite an already newer version.
    await this.jobRepository.upsert(
      {
        name: "",
        data: {},
        status: JobStatus.UNKNOWN,
        createdAt: new Date(Number(ms)),
        ...data,
      },
      {
        onConflictFields: ["queue", "jobId"],
        onConflictAction: "ignore",
      },
    );
    await this.jobRepository.nativeUpdate(
      {
        queue: data.queue,
        jobId: data.jobId,
        $or: [
          { lastEventMs: { $lt: data.lastEventMs } },
          {
            lastEventMs: data.lastEventMs,
            lastEventSeq: { $lt: data.lastEventSeq },
          },
        ],
      },
      data,
    );
  }

  private runInSystemSession(work: () => Promise<void>) {
    // History must outlive the caller's transaction and use the database system role.
    // Bind the fork for repository calls without opening a transaction around a cleanup scan.
    const system = this.jobRepository
      .getEntityManager()
      .fork({ disableContextResolution: true });
    return TransactionContext.create(system, work);
  }
}
