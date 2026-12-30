import { AuthGuard, Workspace } from "@nest-boot/auth";
import { Args, Parent, ResolveField, Resolver } from "@nest-boot/graphql";
import type { ConnectionResult } from "@nest-boot/graphql-connection";
import { UseGuards } from "@nestjs/common";

import { JobConnection } from "../dtos/job.connection.js";
import { JobConnectionArgs } from "../dtos/job-connection.args.js";
import type { Job } from "../entities/job.entity.js";
import { JobService } from "../services/job.service.js";

/** Job history for the current workspace. */
@UseGuards(AuthGuard)
@Resolver(() => Workspace)
export class WorkspaceJobResolver {
  constructor(private readonly jobService: JobService) {}

  /**
   * Paginates jobs belonging to the authorized parent workspace.
   * @param workspace - Parent workspace.
   * @param args - Cursor pagination, filters and creation-time ordering.
   * @returns A page of visible jobs.
   */
  @ResolveField(() => JobConnection, {
    description:
      "Lists visible background jobs for this workspace. Requires the current workspace.",
  })
  async jobs(
    @Parent() workspace: Workspace,
    @Args({ type: () => JobConnectionArgs }) args: JobConnectionArgs,
  ): Promise<ConnectionResult<Job>> {
    return await this.jobService.getWorkspaceJobConnection(args, workspace);
  }
}
