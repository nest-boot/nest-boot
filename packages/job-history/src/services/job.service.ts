import { type ObjectQuery, raw } from "@mikro-orm/core";
import {
  getCurrentAccessCredential,
  Session,
  User,
  UserService,
  Workspace,
  WorkspaceMember,
  WorkspaceService,
} from "@nest-boot/auth";
import {
  type ConnectionResult,
  OrderDirection,
} from "@nest-boot/graphql-connection";
import {
  BaseQueue,
  type JobContext,
  type JobProgress,
  type JobState,
  type QueueJob,
  QueueManager,
} from "@nest-boot/queue";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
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
   * Reads visible history by its persisted ID without contacting Redis.
   * @param id - Persisted history ID.
   * @returns The matching record, or null if missing or inaccessible.
   */
  getJob(id: string): Promise<JobEntity | null>;
  /**
   * Reads visible history for a producer result, filling missing metadata from Redis.
   * @param job - Job returned by the local producer.
   * @returns The matching record, or null if unavailable or owned by a different submitter.
   */
  // eslint-disable-next-line @typescript-eslint/unified-signatures -- Only the producer overload can persist a missing snapshot.
  getJob(job: QueueJob): Promise<JobEntity | null>;
  getJob(input: string | QueueJob): Promise<JobEntity | null> {
    return this.findJob(input);
  }

  /**
   * Requires a visible record, resolving a producer result the same way as getJob.
   * @param input - Persisted history ID or local producer result.
   * @returns The matching history record.
   * @throws {NotFoundException} If the record is missing or inaccessible.
   */
  async getJobOrThrow(input: string | QueueJob): Promise<JobEntity> {
    const job = await this.findJob(input);
    if (!job) {
      throw new NotFoundException("Job not found");
    }
    return job;
  }

  private async findJob(input: string | QueueJob): Promise<JobEntity | null> {
    const user = RequestContext.isActive()
      ? RequestContext.get(User)
      : undefined;
    if (typeof input !== "string") {
      return await this.getSubmittedJob(input, user);
    }
    const workspace = this.workspaceService?.getCurrentWorkspace();
    const scopes: ObjectQuery<JobEntity>[] = [];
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
    return await this.jobRepository.findOne(
      { $and: [{ id: input }, this.visibleFilter({ $or: scopes })] },
      { refresh: true },
    );
  }

  private async getSubmittedJob(
    job: QueueJob,
    user: User | undefined,
  ): Promise<JobEntity | null> {
    if (
      !job?.id ||
      !this.jobVisibilityService.pairs.some(
        ({ queue, name }) => queue === job.queueName && name === job.name,
      )
    ) {
      return null;
    }
    const { headers } = this.queueManager.getJobData(job);
    const { auth } = headers;
    // A submission receipt belongs to the actor that enqueued the job. A write-only
    // credential can receive its own receipt without gaining workspace history access.
    if (!auth) {
      if (!user || !this.isAdminSession(user)) {
        return null;
      }
    } else if (auth.workspaceMemberId) {
      const credential = getCurrentAccessCredential();
      const apiKeyId =
        credential && "id" in credential ? credential.id : undefined;
      const tokenId =
        credential && "accessTokenId" in credential
          ? credential.accessTokenId
          : undefined;
      if (
        !RequestContext.isActive() ||
        !auth.workspaceId ||
        auth.workspaceId !== RequestContext.get(Workspace)?.id ||
        auth.workspaceMemberId !== RequestContext.get(WorkspaceMember)?.id ||
        auth.userId !== user?.id ||
        auth.apiKeyId !== apiKeyId ||
        auth.oauthAccessTokenId !== tokenId
      ) {
        return null;
      }
    } else if (
      auth.userId
        ? auth.userId !== user?.id
        : !auth.workspaceId ||
          auth.workspaceId !== this.workspaceService?.getCurrentWorkspace()?.id
    ) {
      return null;
    }

    const submitted = {
      queue: job.queueName,
      name: job.name,
      jobId: job.id,
      headers,
    };
    const existing = await this.jobRepository.findRegistered(submitted);
    if (existing) {
      return existing;
    }

    // BullMQ can return the retained ID together with a duplicate producer's input.
    const source = this.queueManager
      .getQueues()
      .find((queue) => queue.qualifiedName === job.queueQualifiedName);
    const stored = await source?.getJob(submitted.jobId);
    if (!stored) {
      // A worker may have persisted the snapshot and removed the job during the lookup.
      return await this.jobRepository.findRegistered(submitted);
    }
    if (stored.name !== submitted.name) {
      return null;
    }
    const retained = this.queueManager.getJobData(stored);
    if (JSON.stringify(retained.headers.auth) !== JSON.stringify(auth)) {
      return null;
    }
    return await this.jobRepository.saveSnapshot({
      ...submitted,
      createdAt: new Date(stored.timestamp),
      ...retained,
    });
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
      [raw((alias) => `${alias}."headers"->'auth'->>'userId'`)]: id,
    };
  }

  private workspaceFilter(id: string): ObjectQuery<JobEntity> {
    return {
      [raw((alias) => `${alias}."headers"->'auth'->>'workspaceId'`)]: id,
    };
  }

  private systemFilter(): ObjectQuery<JobEntity> {
    return {
      [raw((alias) => `${alias}."headers"->'auth'->>'userId'`)]: null,
      [raw((alias) => `${alias}."headers"->'auth'->>'workspaceId'`)]: null,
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
    await this.cleanupJob.schedule(
      "cleanup",
      { type: "cron", value: "0 0 * * *" },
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
    const snapshot: JobContext<typeof SyncJob>["payload"]["snapshot"] = {
      ...(job
        ? {
            name: job.name,
            ...this.queueManager.getJobData(job),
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
      snapshot.returnValue = args.returnvalue ?? null;
      snapshot.finishedAt = Number(eventId.split("-")[0]);
    }
    if (state === "failed") {
      snapshot.failedReason = args.failedReason;
      snapshot.finishedAt = Number(eventId.split("-")[0]);
    }
    if (state === "progress") {
      snapshot.progress = args.data;
    }
    await this.syncJob.add(
      { eventId, snapshot },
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
