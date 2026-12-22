import { EntityManager, LockMode, ref } from '@mikro-orm/core';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceRepository,
} from '@nest-boot/auth';
import {
  ConnectionManager,
  OrderDirection,
} from '@nest-boot/graphql-connection';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';

import { CycleConnection } from '../dtos/cycle.connection.js';
import type { CycleConnectionArgs } from '../dtos/cycle-connection.args.js';
import type { CyclesEnableInput } from '../dtos/cycles-enable.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleRepository } from '../repositories/cycle.repository.js';
import { IssueRepository } from '../repositories/issue.repository.js';
import { addCycleDays } from '../utils/add-cycle-days.util.js';
import { cycleDate } from '../utils/cycle-date.util.js';

const UPCOMING_CYCLES = 3;

@Injectable()
export class CycleService {
  constructor(
    private readonly em: EntityManager,
    private readonly cm: ConnectionManager,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly issueRepository: IssueRepository,
  ) {}

  @PreAuthorize('read', Cycle)
  async list(workspace: Workspace | null, args: CycleConnectionArgs) {
    const { id } = requireWorkspace(workspace);
    return await this.cm.find(
      CycleConnection,
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'number',
          direction: OrderDirection.DESC,
        },
      },
      { where: { workspace: id } },
    );
  }

  @PreAuthorize('read', Cycle)
  async enable(
    workspace: Workspace | null,
    input: CyclesEnableInput,
  ): Promise<Cycle> {
    const current = requireWorkspace(workspace);
    authorize('update', current);
    return await this.em.transactional(async () => {
      const locked = await this.workspaceRepository.findOneOrFail(current.id, {
        lockMode: LockMode.PESSIMISTIC_WRITE,
      });
      const today = cycleDate(locked.timezone).format('YYYY-MM-DD');
      if (
        input.startDate < today ||
        input.startDate > addCycleDays(today, 365)
      ) {
        throw new BadRequestException(
          'Choose today or a start date within the next 365 days',
        );
      }
      if (await this.cycleRepository.findOne({ workspace: locked.id })) {
        throw new ConflictException('Cycles are already enabled');
      }
      const first = this.createCycle(locked.id, 1, input);
      let next = first;
      for (let i = 0; i < UPCOMING_CYCLES; i++) {
        next = this.appendCycle(next);
      }
      return first;
    });
  }

  async requireAssignable(workspace: Workspace, id?: string | null) {
    if (id === undefined) {
      return null;
    }
    authorize('read', Cycle);
    if (id === null) {
      return null;
    }
    const cycle = await this.cycleRepository.findOne(
      {
        workspace: workspace.id,
        id,
        closedAt: null,
        endDate: { $gte: cycleDate(workspace.timezone).format('YYYY-MM-DD') },
      },
      { lockMode: LockMode.PESSIMISTIC_READ },
    );
    if (!cycle) {
      throw new BadRequestException('Cycle is unavailable in this workspace');
    }
    return cycle;
  }

  async rollOverDueCycles(now = new Date()): Promise<void> {
    // A workspace can already be a calendar day ahead of UTC.
    const candidates = await this.cycleRepository.find(
      {
        closedAt: null,
        endDate: { $lte: cycleDate('UTC', now).format('YYYY-MM-DD') },
      },
      { fields: ['workspace'] },
    );
    const workspaceIds = new Set(
      candidates.map(({ workspace }) => workspace.id),
    );
    for (const id of workspaceIds) {
      await this.em.transactional(
        async () => {
          const workspace = await this.workspaceRepository.findOne(id, {
            lockMode: LockMode.PESSIMISTIC_WRITE,
          });
          if (!workspace) {
            return;
          }
          const today = cycleDate(workspace.timezone, now).format('YYYY-MM-DD');
          const pending = await this.cycleRepository.find(
            { workspace: id, closedAt: null },
            {
              orderBy: { number: 'asc' },
              lockMode: LockMode.PESSIMISTIC_WRITE,
            },
          );
          // Catch up after downtime in one transaction, recording one issue change.
          const expired: Cycle[] = [];
          while (pending.length && pending[0].endDate < today) {
            const closing = pending[0];
            closing.closedAt = now;
            expired.push(closing);
            pending.push(this.appendCycle(pending[pending.length - 1]));
            pending.shift();
          }
          if (!expired.length) {
            return;
          }
          const active = pending[0];
          const issues = await this.issueRepository.find(
            {
              workspace: id,
              cycle: { $in: expired.map((cycle) => cycle.id) },
              archivedAt: null,
              trashedAt: null,
              completedAt: null,
              canceledAt: null,
            },
            { orderBy: { id: 'asc' }, lockMode: LockMode.PESSIMISTIC_WRITE },
          );
          for (const issue of issues) {
            issue.cycle = ref(active);
            issue.lastModifiedAt = now;
            issue.lastModifiedBy = null;
          }
        },
        { clear: true },
      );
    }
  }

  private appendCycle(previous: Cycle): Cycle {
    return this.createCycle(previous.workspace.id, previous.number + 1, {
      startDate: addCycleDays(previous.endDate, 1),
      durationWeeks: previous.durationWeeks,
    });
  }

  private createCycle(
    workspace: string,
    number: number,
    { startDate, durationWeeks }: CyclesEnableInput,
  ): Cycle {
    const cycle = this.cycleRepository.create({
      workspace,
      number,
      durationWeeks,
      startDate,
      endDate: addCycleDays(startDate, durationWeeks * 7 - 1),
    });
    this.em.persist(cycle);
    return cycle;
  }
}
