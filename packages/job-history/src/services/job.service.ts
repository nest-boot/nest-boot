import { type ObjectQuery, raw } from "@mikro-orm/core";
import {
  Session,
  User,
  UserService,
  type Workspace,
  WorkspaceService,
} from "@nest-boot/auth";
import {
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import {
  BaseQueue,
  type JobExecution,
  type JobProgress,
  type JobState,
  type QueueJob,
  QueueManager,
} from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";

import { JobConnection } from "../dtos/job.connection.js";
import type { JobConnectionArgs } from "../dtos/job-connection.args.js";
import { Job as JobEntity } from "../entities/job.entity.js";
import { JobStatus } from "../enums/job-status.enum.js";
import { CleanupJob } from "../jobs/cleanup.job.js";
import { SyncJob } from "../jobs/sync.job.js";
import { JobRepository } from "../repositories/job.repository.js";
import { JobVisibilityService } from "./job-visibility.service.js";

const jobStatuses = new Map<string, JobStatus>(
  Object.values(JobStatus).map((status) => [status, status]),
);

/** Manages Job history queries and forwards Redis events to the persistence queue. */
@Injectable()
export class JobService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobService.name);
  private readonly subscriptions = new Map<string, (() => void)[]>();
  private readonly pending = new Set<Promise<void>>();
  private shutdown?: Promise<void>;

  constructor(
    private readonly jobRepository: JobRepository,
    private readonly syncJob: SyncJob,
    private readonly cleanupJob: CleanupJob,
    private readonly queueManager: QueueManager,
    private readonly userService: UserService,
    @Inject(WorkspaceService)
    private readonly workspaceService: WorkspaceService | null,
    private readonly jobVisibilityService: JobVisibilityService,
  ) {}

  /**
   * Registers an accepted job immediately without overwriting a newer event.
   * @param job - Job returned by the producer.
   * @returns Persistent history record.
   * @throws {ConflictException} If BullMQ kept a different job name or submitter.
   */
  async register(job: QueueJob) {
    if (!job.id) {
      throw new Error("The queue returned no job ID");
    }
    // On deduplication BullMQ returns the retained ID with the caller's input.
    const submitted = {
      queue: job.queueName,
      name: job.name,
      jobId: job.id,
      data: this.queueManager.historyData(job),
    };
    const source = this.queueManager
      .getQueues()
      .find((queue) => queue.qualifiedName === job.queueQualifiedName);
    const stored = await source?.getJob(submitted.jobId);
    if (!stored) {
      // A fast worker may already have removed the job. Never guess its owner.
      return await this.jobRepository.findRegistered(submitted);
    }
    const data = this.queueManager.historyData(stored);
    const context = JSON.stringify(data.__REQUEST_CONTEXT__);
    if (
      stored.name !== submitted.name ||
      context !== JSON.stringify(submitted.data.__REQUEST_CONTEXT__)
    ) {
      throw new ConflictException(
        "Job registration conflicts with the retained job",
      );
    }
    return await this.jobRepository.register({
      queue: stored.queueName,
      name: stored.name,
      jobId: submitted.jobId,
      createdAt: new Date(stored.timestamp),
      // Match Redis JSON semantics. MikroORM otherwise writes absent actor IDs as null.
      data: { ...data, __REQUEST_CONTEXT__: JSON.parse(context) as unknown },
    });
  }

  /**
   * Reads one visible task across the caller’s authorized scopes.
   * @param id - Persisted Job ID.
   * @returns Matching record in the authorized scope, or null.
   */
  async getJob(id: string): Promise<JobEntity | null> {
    const scopes: ObjectQuery<JobEntity>[] = [];
    const user = RequestContext.isActive()
      ? RequestContext.get(User)
      : undefined;
    const workspace = this.workspaceService?.getCurrentWorkspace();
    if (user?.id) {
      scopes.push(this.userFilter(user.id));
      if (this.isAdminSession(user)) {
        scopes.push(this.systemFilter());
      }
    }
    if (workspace?.id) {
      scopes.push(this.workspaceFilter(workspace.id));
    }
    if (!scopes.length) {
      throw new ForbiddenException(
        "A user or authorized workspace is required.",
      );
    }
    if (typeof id !== "string") {
      return null;
    }
    return await this.jobRepository.findOne(
      { $and: [{ id }, this.visibleFilter({ $or: scopes })] },
      { refresh: true },
    );
  }

  /**
   * Paginates tasks belonging to the current user.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @param parent - Optional parent user whose jobs were requested.
   * @returns A page of jobs in the authorized scope.
   */
  async getUserJobConnection(
    args: JobConnectionArgs,
    parent?: User,
  ): Promise<ConnectionResult<JobEntity>> {
    const user = this.currentUser();
    if (parent && parent.id !== user.id) {
      throw new ForbiddenException(
        "Only the current user's jobs are accessible.",
      );
    }
    return await this.getScopedJobConnection(this.userFilter(user.id), args);
  }

  /**
   * Paginates tasks in the authenticated, selected workspace.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @param parent - Optional parent workspace whose jobs were requested.
   * @returns A page of jobs in the authorized scope.
   */
  async getWorkspaceJobConnection(
    args: JobConnectionArgs,
    parent?: Workspace,
  ): Promise<ConnectionResult<JobEntity>> {
    const workspace = this.workspaceService?.getCurrentWorkspace();
    if (!workspace?.id || (parent && parent.id !== workspace.id)) {
      throw new ForbiddenException(
        "An authorized current workspace is required.",
      );
    }
    return await this.getScopedJobConnection(
      this.workspaceFilter(workspace.id),
      args,
    );
  }

  /**
   * Paginates unowned tasks after checking the current administrator session.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  async getSystemJobConnection(
    args: JobConnectionArgs,
  ): Promise<ConnectionResult<JobEntity>> {
    if (!this.isAdminSession(this.currentUser())) {
      throw new ForbiddenException("An administrator session is required.");
    }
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

  private isAdminSession(user: User): boolean {
    return !!RequestContext.get(Session) && this.userService.isAdmin(user);
  }

  private userFilter(id: string): ObjectQuery<JobEntity> {
    return {
      [raw(
        (alias) => `${alias}."data"->'__REQUEST_CONTEXT__'->'auth'->>'userId'`,
      )]: id,
    };
  }

  private workspaceFilter(id: string): ObjectQuery<JobEntity> {
    return {
      [raw(
        (alias) =>
          `${alias}."data"->'__REQUEST_CONTEXT__'->'auth'->>'workspaceId'`,
      )]: id,
    };
  }

  private systemFilter(): ObjectQuery<JobEntity> {
    return {
      [raw(
        (alias) => `${alias}."data"->'__REQUEST_CONTEXT__'->'auth'->>'userId'`,
      )]: null,
      [raw(
        (alias) =>
          `${alias}."data"->'__REQUEST_CONTEXT__'->'auth'->>'workspaceId'`,
      )]: null,
    };
  }

  private async getScopedJobConnection(
    where: ObjectQuery<JobEntity>,
    args: JobConnectionArgs,
  ): Promise<ConnectionResult<JobEntity>> {
    if (args.orderBy && args.orderBy.field !== "createdAt") {
      throw new BadRequestException("Jobs can only be ordered by CREATED_AT.");
    }
    return await JobConnection.find(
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

  private visibleFilter(where: ObjectQuery<JobEntity>): ObjectQuery<JobEntity> {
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
      if (source === this.syncJob.queue) {
        continue;
      }
      const events = source.queueEvents;
      const unsubscribe: (() => void)[] = [];
      this.subscriptions.set(source.name, unsubscribe);
      for (const state of [
        "waiting",
        "active",
        "delayed",
        "waiting-children",
        "completed",
        "failed",
        "progress",
      ] as const) {
        const forward = (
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
        };
        events.on(state, forward);
        unsubscribe.push(() => {
          events.off(state, forward);
        });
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
    const job = await source.getJob(args.jobId);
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
            data: this.queueManager.historyData(job),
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

  private async stopForwarding(): Promise<void> {
    for (const listeners of this.subscriptions.values()) {
      for (const unsubscribe of listeners) {
        unsubscribe();
      }
    }
    this.subscriptions.clear();
    await Promise.all(this.pending);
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
      () => this.queueManager.stop([...this.subscriptions.keys()]),
      () => this.stopForwarding(),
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
