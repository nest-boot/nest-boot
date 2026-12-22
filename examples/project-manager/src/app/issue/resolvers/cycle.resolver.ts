import { AuthWorkspace, PreAuthorize, Workspace } from '@nest-boot/auth';
import {
  Args,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { CycleConnection } from '../dtos/cycle.connection.js';
import { CycleConnectionArgs } from '../dtos/cycle-connection.args.js';
import { CyclesEnableInput } from '../dtos/cycles-enable.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleService } from '../services/cycle.service.js';
import { addCycleDays } from '../utils/add-cycle-days.util.js';
import { cycleDate } from '../utils/cycle-date.util.js';

@Resolver(() => Cycle)
export class CycleResolver {
  constructor(private readonly cycleService: CycleService) {}

  @ResolveField(() => Date, {
    description:
      'Inclusive start instant at midnight on the first workspace day.',
  })
  startsAt(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ): Date {
    return cycleDate(
      requireWorkspace(workspace).timezone,
      cycle.startDate,
    ).toDate();
  }

  @ResolveField(() => Date, {
    description:
      'Exclusive end instant at midnight after the final workspace day.',
  })
  endsAt(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ): Date {
    return cycleDate(
      requireWorkspace(workspace).timezone,
      addCycleDays(cycle.endDate, 1),
    ).toDate();
  }

  @Query(() => CycleConnection, {
    description:
      'Lists workspace cycles, newest first by default. Filter issues by cycle_id to read their work.',
  })
  async cycles(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: CycleConnectionArgs,
  ) {
    return await this.cycleService.list(workspace, args);
  }

  @PreAuthorize('update', Workspace)
  @Mutation(() => Cycle, {
    description:
      'Starts recurring cycles in the current workspace and returns cycle one. Requires workspace update and cycle read permissions.',
  })
  async cyclesEnable(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'First day and length of the recurring cycles.',
    })
    input: CyclesEnableInput,
  ) {
    return await this.cycleService.enable(workspace, input);
  }
}
