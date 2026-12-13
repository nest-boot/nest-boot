import { EntityManager, type FilterQuery, raw } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { ApiKey, User, UserService, WorkspaceService } from "@nest-boot/auth";
import {
  type ConnectionArgsInterface,
  ConnectionManager,
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import { BaseQueue, type JobExecution, QueueManager } from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { Job as BullmqJob, type JobProgress, type JobState } from "bullmq";

import { JobConnection } from "../dtos/job.connection.js";
import { Job as JobEntity } from "../entities/job.entity.js";
import { JobStatus } from "../enums/job-status.enum.js";
import { CleanupJob } from "../jobs/cleanup.job.js";
import { SyncJob } from "../jobs/sync.job.js";
import { JobQueue } from "../queues/job.queue.js";
import { JobRepository } from "../repositories/job.repository.js";
import { JobVisibilityService } from "./job-visibility.service.js";

const jobStatuses = new Map<string, JobStatus>(
  Object.values(JobStatus).map((status) => [status, status]),
);

/** Manages Job history queries and forwards Redis events to the persistence queue. */
@Injectable()
export class JobService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobService.name);
  private readonly sources: BaseQueue[] = [];
  private readonly pending = new Set<Promise<void>>();
  private shutdown?: Promise<void>;

  constructor(
    private readonly jobRepository: JobRepository,
    private readonly em: EntityManager,
    private readonly syncJob: SyncJob,
    private readonly cleanupJob: CleanupJob,
    private readonly queueManager: QueueManager,
    private readonly userService: UserService,
    @Inject(WorkspaceService)
    private readonly workspaceService: WorkspaceService | null,
    private readonly jobVisibilityService: JobVisibilityService,
  ) {
    this.syncJob.queue.on("error", (error) => {
      this.logger.error(error);
    });
  }

  /**
   * Reads one task belonging to the current user.
   * @param id - Persisted Job UUID.
   * @returns Matching record in the authorized scope, or null.
   */
  async getUserJob(id: string): Promise<JobEntity | null> {
    return await this.getScopedJob(id, this.userFilter());
  }

  /**
   * Paginates tasks belonging to the current user.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  async getUserJobConnection(
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.getScopedJobConnection(this.userFilter(), args);
  }

  /**
   * Reads one task in the authenticated, selected workspace.
   * @param id - Persisted Job UUID.
   * @returns Matching record in the authorized scope, or null.
   */
  async getWorkspaceJob(id: string): Promise<JobEntity | null> {
    return await this.getScopedJob(id, this.workspaceFilter());
  }

  /**
   * Paginates tasks in the authenticated, selected workspace.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  async getWorkspaceJobConnection(
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.getScopedJobConnection(this.workspaceFilter(), args);
  }

  /**
   * Reads an unowned task after checking the current administrator session.
   * @param id - Persisted Job UUID.
   * @returns Matching record in the authorized scope, or null.
   */
  async getSystemJob(id: string): Promise<JobEntity | null> {
    return await this.getScopedJob(id, this.systemFilter());
  }

  /**
   * Paginates unowned tasks after checking the current administrator session.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  async getSystemJobConnection(
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.getScopedJobConnection(this.systemFilter(), args);
  }

  private currentUser(): User {
    const user = RequestContext.isActive()
      ? RequestContext.get(User)
      : undefined;
    if (!user?.id) {
      throw new ForbiddenException("An authenticated user is required.");
    }
    return user;
  }

  private userFilter(): FilterQuery<JobEntity> {
    return {
      [raw((alias) => `${alias}."data"->>'userId'`)]: this.currentUser().id,
    };
  }

  private workspaceFilter(): FilterQuery<JobEntity> {
    const workspace = this.workspaceService?.getCurrentWorkspace();
    if (!workspace?.id) {
      throw new ForbiddenException(
        "An authorized current workspace is required.",
      );
    }
    return {
      [raw((alias) => `${alias}."data"->>'workspaceId'`)]: workspace.id,
    };
  }

  private systemFilter(): FilterQuery<JobEntity> {
    const user = this.currentUser();
    // API credentials must not inherit their owner's administrator role.
    if (RequestContext.get(ApiKey) || !this.userService.isAdmin(user)) {
      throw new ForbiddenException("An administrator session is required.");
    }
    return {
      [raw((alias) => `${alias}."data"->>'userId'`)]: null,
      [raw((alias) => `${alias}."data"->>'workspaceId'`)]: null,
    };
  }

  private async getScopedJob(
    id: string,
    where: FilterQuery<JobEntity>,
  ): Promise<JobEntity | null> {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      return null;
    }
    return await this.jobRepository.findOne(
      { $and: [{ id }, this.visibleFilter(where)] },
      { refresh: true },
    );
  }

  private async getScopedJobConnection(
    where: FilterQuery<JobEntity>,
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    if (args.orderBy && args.orderBy.field !== "createdAt") {
      throw new BadRequestException("Jobs can only be ordered by CREATED_AT.");
    }
    return await new ConnectionManager(this.em as SqlEntityManager).find(
      JobConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: "createdAt",
          direction: OrderDirection.DESC,
        },
      },
      {
        where: this.visibleFilter(where),
        refresh: true,
      },
    );
  }

  private visibleFilter(where: FilterQuery<JobEntity>): FilterQuery<JobEntity> {
    const pairs = this.jobVisibilityService.pairs;
    return pairs.length
      ? { $and: [where, { $or: pairs }] }
      : { id: { $in: [] } };
  }

  /** Attaches history forwarding before QueueManager starts its event readers. */
  async onModuleInit(): Promise<void> {
    await this.cleanupJob.upsertJobScheduler(
      "cleanup",
      { pattern: "0 0 * * *", tz: "UTC" },
      {},
    );
    for (const source of this.queueManager.getQueues()) {
      if (source instanceof JobQueue) {
        continue;
      }
      const events = source.queueEvents;
      this.sources.push(source);
      for (const state of [
        "waiting",
        "active",
        "delayed",
        "waiting-children",
        "completed",
        "failed",
        "progress",
      ] as const) {
        events.on(
          state,
          (
            args: {
              jobId: string;
              data?: JobProgress;
              returnvalue?: unknown;
              failedReason?: string;
            },
            id: string,
          ) => {
            const pending = this.forward(source, state, args, id)
              .catch((error: unknown) => {
                this.logger.error(error);
              })
              .finally(() => this.pending.delete(pending));
            this.pending.add(pending);
          },
        );
      }
    }
  }

  private async forward(
    source: BaseQueue,
    state: JobState | "progress",
    args: {
      jobId: string;
      data?: JobProgress;
      returnvalue?: unknown;
      failedReason?: string;
    },
    eventId: string,
  ): Promise<void> {
    const job = await BullmqJob.fromId(source, args.jobId);
    const stateValue =
      state === "progress"
        ? await job?.getState()
        : state === "waiting" && job?.priority
          ? "prioritized"
          : state;
    const status = jobStatuses.get(stateValue ?? "");
    const data: JobExecution<typeof SyncJob>["data"]["data"] = {
      ...(job
        ? {
            name: job.name,
            data: job.data ?? {},
            progress: job.progress,
            returnValue: job.returnvalue ?? null,
            failedReason: job.failedReason ?? null,
            createdAt: job.timestamp,
            startedAt: job.processedOn ?? null,
            finishedAt: job.finishedOn ?? null,
          }
        : {}),
      queue: source.name,
      jobId: args.jobId,
      ...(status && status !== JobStatus.UNKNOWN ? { status } : {}),
    };
    if (state === "completed") {
      data.returnValue = args.returnvalue ?? null;
      data.finishedAt = Number(eventId.split("-")[0]);
    }
    if (state === "failed") {
      data.failedReason = args.failedReason;
      data.finishedAt = Number(eventId.split("-")[0]);
    }
    if (state === "progress") {
      data.progress = args.data;
    }
    await this.syncJob.add(
      { eventId, data },
      {
        deduplication: {
          id: JSON.stringify([source.qualifiedName, eventId]),
          ttl: 24 * 60 * 60 * 1000,
        },
      },
    );
  }

  private async closeReaders(): Promise<void> {
    const results = await Promise.allSettled(
      this.sources.map(async (source) => {
        await source.queueEvents.close();
      }),
    );
    await Promise.all(this.pending);
    const failed = results.find((result) => result.status === "rejected");
    if (failed) {
      throw failed.reason;
    }
  }

  /**
   * Drains source Workers, event forwarding, then the persistence Worker.
   * @returns Shared completion of synchronization shutdown.
   */
  onModuleDestroy(): Promise<void> {
    return (this.shutdown ??= this.close());
  }

  private async close(): Promise<void> {
    const failures: unknown[] = [];
    for (const close of [
      () => this.queueManager.stop(this.sources.map((source) => source.name)),
      () => this.closeReaders(),
      () => this.queueManager.stop([this.syncJob.queue.name]),
    ]) {
      try {
        await close();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) {
      throw new AggregateError(
        failures,
        "Failed to close Job synchronization.",
      );
    }
  }
}
