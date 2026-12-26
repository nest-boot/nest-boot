import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { CycleConnection } from '../dtos/cycle.connection.js';
import { CycleConnectionArgs } from '../dtos/cycle-connection.args.js';
import { CycleShiftAllInput } from '../dtos/cycle-shift-all.input.js';
import { CycleUpdateInput } from '../dtos/cycle-update.input.js';
import { CyclesEnableInput } from '../dtos/cycles-enable.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleService } from '../services/cycle.service.js';
import { CycleManagementService } from '../services/cycle-management.service.js';
import { cycleDate } from '../utils/cycle-date.util.js';
import { cycleEndInstant } from '../utils/cycle-end-instant.util.js';

@Resolver(() => Cycle)
export class CycleResolver {
  constructor(
    private readonly cycleService: CycleService,
    private readonly cycleManagementService: CycleManagementService,
  ) {}

  @Query(() => Cycle, { description: 'Find a workspace cycle by ID.' })
  async cycle(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'Workspace cycle ID.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.cycleService.get(workspace, id);
  }

  @Mutation(() => Cycle, {
    description:
      'Move a future cycle and every later cycle by the same offset. Updates the workspace start weekday.',
  })
  async cycleShiftAll(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'Starting cycle and day offset.' })
    input: CycleShiftAllInput,
  ) {
    return await this.cycleManagementService.shift(workspace, input);
  }

  @Mutation(() => Cycle, {
    description: 'Archive a cycle and detach its issues without deleting them.',
  })
  async cycleArchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'Workspace cycle ID.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.cycleManagementService.archive(workspace, id);
  }

  @ResolveField(() => Date, {
    description:
      'Inclusive workspace start instant, respecting same-day re-enablement.',
  })
  startsAt(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ): Date {
    return (
      cycle.startedAt ??
      cycleDate(requireWorkspace(workspace).timezone, cycle.startDate).toDate()
    );
  }

  @ResolveField(() => Date, {
    description: 'Exclusive end instant, including an immediate early close.',
  })
  endsAt(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ): Date {
    return (
      cycle.closedAt ??
      cycleEndInstant(cycle, requireWorkspace(workspace).timezone)
    );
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

  @PreAuthorize('write', Cycle)
  @Mutation(() => Cycle, {
    description:
      'Starts recurring cycles in the current workspace and returns the first new cycle. Requires `cycle:write`.',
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

  @ResolveField(() => Boolean, {
    description: 'Contains today and has not closed.',
  })
  isActive(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ) {
    const today = cycleDate(requireWorkspace(workspace).timezone).format(
      'YYYY-MM-DD',
    );
    return (
      !cycle.archivedAt &&
      !cycle.closedAt &&
      cycle.startDate <= today &&
      today <= cycle.endDate
    );
  }

  @ResolveField(() => Boolean, { description: 'Has ended or closed early.' })
  isPast(@Parent() cycle: Cycle, @AuthWorkspace() workspace: Workspace | null) {
    const today = cycleDate(requireWorkspace(workspace).timezone).format(
      'YYYY-MM-DD',
    );
    return !!cycle.closedAt || cycle.endDate < today;
  }

  @ResolveField(() => Boolean, { description: 'Starts after today.' })
  isFuture(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ) {
    const today = cycleDate(requireWorkspace(workspace).timezone).format(
      'YYYY-MM-DD',
    );
    return !cycle.archivedAt && !cycle.closedAt && cycle.startDate > today;
  }

  @ResolveField(() => Boolean, { description: 'First upcoming period.' })
  async isNext(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ) {
    return (await this.cycleService.neighbor(workspace, true))?.id === cycle.id;
  }

  @ResolveField(() => Boolean, { description: 'Most recently ended period.' })
  async isPrevious(
    @Parent() cycle: Cycle,
    @AuthWorkspace() workspace: Workspace | null,
  ) {
    return (
      (await this.cycleService.neighbor(workspace, false))?.id === cycle.id
    );
  }

  @PreAuthorize('write', Cycle)
  @Mutation(() => Cycle, {
    description:
      'Edit details, future dates or the active end date. Extending a period can shorten the next one.',
  })
  async cycleUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'Workspace cycle ID.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', { description: 'Fields to change.' })
    input: CycleUpdateInput,
  ) {
    return await this.cycleManagementService.change(workspace, id, input);
  }

  @PreAuthorize('write', Cycle)
  @Mutation(() => Cycle, {
    description: 'Start the next cycle immediately and roll open work forward.',
  })
  async cycleStartToday(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'Workspace cycle ID.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.cycleManagementService.change(workspace, id, 'start');
  }

  @PreAuthorize('write', Cycle)
  @Mutation(() => Cycle, {
    description: 'End the active cycle at the end of today in workspace time.',
  })
  async cycleEndToday(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'Workspace cycle ID.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.cycleManagementService.change(workspace, id, 'end');
  }
}
