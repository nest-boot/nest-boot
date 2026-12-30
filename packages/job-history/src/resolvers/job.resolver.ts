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
import type { ConnectionResult } from "@nest-boot/graphql-connection";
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
   * Reads a task visible in any authorized scope.
   * @param id - Persisted Job ID.
   * @returns Matching record in the authorized scope, or null.
   */
  @Query(() => JobEntity, {
    nullable: true,
    description:
      "Finds a background job by history ID within the authorized user, workspace or system scopes. Returns null for missing or inaccessible jobs.",
  })
  async job(
    @Args("id", {
      type: () => ID,
      description: "The persisted job history ID.",
    })
    id: string,
  ): Promise<JobEntity | null> {
    return await this.jobService.getJob(id);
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
  async jobs(
    @Args({ type: () => JobConnectionArgs })
    args: JobConnectionArgs,
  ): Promise<ConnectionResult<JobEntity>> {
    return await this.jobService.getSystemJobConnection(args);
  }
}
