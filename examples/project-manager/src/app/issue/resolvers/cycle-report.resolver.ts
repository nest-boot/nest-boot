import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import {
  Args,
  Float,
  Int,
  Parent,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { IssueConnection } from '../dtos/issue.connection.js';
import { IssueConnectionArgs } from '../dtos/issue-connection.args.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleReportService } from '../services/cycle-report.service.js';

@Resolver(() => Cycle)
export class CycleReportResolver {
  constructor(private readonly cycleReportService: CycleReportService) {}

  @ResolveField(() => IssueConnection, {
    description: 'Issues currently assigned to this cycle.',
  })
  async issues(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.cycleReportService.issues(workspace, cycle, args);
  }

  @ResolveField(() => IssueConnection, {
    description:
      'Current issues recorded as unfinished when the cycle closed, including those since moved. Requires issue history access.',
  })
  async uncompletedIssuesUponClose(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
    @Args() args: IssueConnectionArgs,
  ) {
    return await this.cycleReportService.issues(workspace, cycle, args, true);
  }

  @ResolveField(() => Int, {
    nullable: true,
    description:
      'Current weight for unestimated work, or null for issue counts.',
  })
  async defaultIssueEstimate(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return await this.cycleReportService.defaultWeight(workspace, cycle);
  }

  @ResolveField(() => Float, {
    nullable: true,
    description:
      'Upcoming capacity in issues or points, based on recent throughput or five units per active user per scheduled week. Requires history access and member access for the fallback.',
  })
  async capacity(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (
      (await this.cycleReportService.capacity(workspace, cycle))?.units ?? null
    );
  }

  @ResolveField(() => Boolean, {
    description:
      'Whether the upcoming capacity is estimated from active workspace users instead of cycle history.',
  })
  async capacityBasedOnMembers(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (
      (await this.cycleReportService.capacity(workspace, cycle))?.fromMembers ??
      false
    );
  }

  @ResolveField(() => Int, {
    description:
      'Total scope in issues or points at closure or at the time of the query.',
  })
  async scope(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.scope(workspace, cycle)).scope;
  }

  @ResolveField(() => Int, {
    description: 'Completed units at closure or at the time of the query.',
  })
  async completedScope(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.scope(workspace, cycle)).done;
  }

  @ResolveField(() => Int, {
    description: 'Work in progress at closure or at the time of the query.',
  })
  async inProgressScope(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.scope(workspace, cycle)).started;
  }
  @ResolveField(() => Float, {
    description:
      'Fraction of scope achieved, counting started work at one quarter of its estimate.',
  })
  async progress(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    const { scope, done, started, count, completed, startedCount } =
      await this.cycleReportService.scope(workspace, cycle);
    if (!scope) {
      return count ? (completed + startedCount / 4) / count : 0;
    }
    if (done === scope && completed < count) {
      return 0.999;
    }
    return (done + started / 4) / scope;
  }

  @ResolveField(() => [Int], {
    description:
      'Daily total units through the last completed local day or cycle closure. Requires issue history access.',
  })
  async scopeHistory(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.history(workspace, cycle)).map(
      (day) => day.scope,
    );
  }

  @ResolveField(() => [Int], {
    description:
      'Daily completed units through the last completed local day or cycle closure. Requires issue history access.',
  })
  async completedScopeHistory(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.history(workspace, cycle)).map(
      (day) => day.done,
    );
  }

  @ResolveField(() => [Int], {
    description:
      'Daily in-progress units through the last completed local day or cycle closure. Requires issue history access.',
  })
  async inProgressScopeHistory(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.history(workspace, cycle)).map(
      (day) => day.started,
    );
  }

  @ResolveField(() => [Int], {
    description:
      'Daily issue count through the last completed local day or cycle closure. Requires issue history access.',
  })
  async issueCountHistory(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.history(workspace, cycle)).map(
      (day) => day.count,
    );
  }

  @ResolveField(() => [Int], {
    description:
      'Daily completed issue count through the last completed local day or cycle closure. Requires issue history access.',
  })
  async completedIssueCountHistory(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() cycle: Cycle,
  ) {
    return (await this.cycleReportService.history(workspace, cycle)).map(
      (day) => day.completed,
    );
  }
}
