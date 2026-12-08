import { AuthGuard } from "@nest-boot/auth";
import {
  Args,
  Float,
  ID,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";
import type {
  ConnectionArgsInterface,
  ConnectionResult,
} from "@nest-boot/graphql-connection";
import { UseGuards } from "@nestjs/common";

import { JobConnection } from "../dtos/job.connection.js";
import { JobConnectionArgs } from "../dtos/job-connection.args.js";
import { Job as JobEntity } from "../entities/job.entity.js";
import { JobService } from "../services/job.service.js";

/** Authenticated Job queries with visibility and ownership enforced by JobService. */
@UseGuards(AuthGuard)
@Resolver(() => JobEntity)
export class JobResolver {
  constructor(private readonly jobService: JobService) {}

  /**
   * Returns numeric progress without exposing arbitrary BullMQ progress payloads.
   * @param job - Authorized parent job.
   * @returns Finite numeric progress, or null for other progress values.
   */
  @ResolveField(() => Float, {
    nullable: true,
    description:
      "Finite numeric progress reported by the job worker, or null when unset or non-numeric.",
  })
  progress(@Parent() job: JobEntity): number | null {
    return typeof job.progress === "number" && Number.isFinite(job.progress)
      ? job.progress
      : null;
  }

  /**
   * Reads a task belonging to the current user.
   * @param id - Persisted Job UUID.
   * @returns Matching record in the authorized scope, or null.
   */
  @Query(() => JobEntity, {
    nullable: true,
    description:
      "Finds a visible background job owned by the current authenticated user by UUID, or returns null if not found.",
  })
  async userJob(
    @Args("id", {
      type: () => ID,
      description: "The UUID of the user-scoped job to fetch.",
    })
    id: string,
  ): Promise<JobEntity | null> {
    return await this.jobService.getUserJob(id);
  }

  /**
   * Paginates tasks belonging to the current user.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  @Query(() => JobConnection, {
    description:
      "Lists visible background jobs owned by the current authenticated user, with cursor pagination and filters.",
  })
  async userJobs(
    @Args({ type: () => JobConnectionArgs })
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.jobService.getUserJobConnection(args);
  }

  /**
   * Reads a task in the authorized current workspace.
   * @param id - Persisted Job UUID.
   * @returns Matching record in the authorized scope, or null.
   */
  @Query(() => JobEntity, {
    nullable: true,
    description:
      "Finds a visible background job belonging to the current workspace by UUID, or returns null if not found.",
  })
  async workspaceJob(
    @Args("id", {
      type: () => ID,
      description: "The UUID of the workspace-scoped job to fetch.",
    })
    id: string,
  ): Promise<JobEntity | null> {
    return await this.jobService.getWorkspaceJob(id);
  }

  /**
   * Paginates tasks in the authorized current workspace.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  @Query(() => JobConnection, {
    description:
      "Lists visible background jobs belonging to the current workspace, with cursor pagination and filters.",
  })
  async workspaceJobs(
    @Args({ type: () => JobConnectionArgs })
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.jobService.getWorkspaceJobConnection(args);
  }

  /**
   * Reads an unowned task after administrator authorization.
   * @param id - Persisted Job UUID.
   * @returns Matching record in the authorized scope, or null.
   */
  @Query(() => JobEntity, {
    nullable: true,
    description:
      "Finds a visible system-scoped background job (unassociated with a user or workspace) by UUID. Requires platform administrator authorization.",
  })
  async systemJob(
    @Args("id", {
      type: () => ID,
      description: "The UUID of the system-scoped job to fetch.",
    })
    id: string,
  ): Promise<JobEntity | null> {
    return await this.jobService.getSystemJob(id);
  }

  /**
   * Paginates unowned tasks after administrator authorization.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of jobs in the authorized scope.
   */
  @Query(() => JobConnection, {
    description:
      "Lists visible system-scoped background jobs with cursor pagination and filters. Requires platform administrator authorization.",
  })
  async systemJobs(
    @Args({ type: () => JobConnectionArgs })
    args: ConnectionArgsInterface<JobEntity>,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.jobService.getSystemJobConnection(args);
  }
}
