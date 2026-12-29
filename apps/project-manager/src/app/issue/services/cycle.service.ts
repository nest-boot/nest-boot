import { EntityManager, LockMode, ref } from '@mikro-orm/core';
import {
  authorize,
  PreAuthorize,
  type Workspace,
  WorkspaceRepository,
} from '@nest-boot/auth';
import { OrderDirection } from '@nest-boot/graphql-connection';
import { RequestContext } from '@nest-boot/request-context';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import { createOnce } from '@/app/common/utils/create-once.util.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { CycleConnection } from '../dtos/cycle.connection.js';
import type { CycleConnectionArgs } from '../dtos/cycle-connection.args.js';
import type { CyclesEnableInput } from '../dtos/cycles-enable.input.js';
import type { WorkspaceSettingsUpdateInput } from '../dtos/workspace-settings-update.input.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleRepository } from '../repositories/cycle.repository.js';
import { WorkspaceSettingsRepository } from '../repositories/workspace-settings.repository.js';
import { addCycleDays } from '../utils/add-cycle-days.util.js';
import { cycleDate } from '../utils/cycle-date.util.js';
import { nextCycleStart } from '../utils/next-cycle-start.util.js';
import { CycleAssignmentService } from './cycle-assignment.service.js';
import { CycleScheduleService } from './cycle-schedule.service.js';

/**
 * Checks the first day against the workspace calendar.
 * @param startDate - Requested start date.
 * @param today - Current date in the workspace time zone.
 * @throws {BadRequestException} If the date falls outside the scheduling window.
 */
function validateFirstDate(startDate: string, today: string) {
  if (startDate < today || startDate > addCycleDays(today, 365)) {
    throw new BadRequestException(
      'Choose today or a start date within the next 365 days',
    );
  }
}

const nextSlot = Symbol('nextCycle');
const previousSlot = Symbol('previousCycle');

@Injectable()
export class CycleService {
  constructor(
    private readonly em: EntityManager,
    private readonly issueStatusService: IssueStatusService,
    private readonly cycleScheduleService: CycleScheduleService,
    private readonly cycleAssignmentService: CycleAssignmentService,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly cycleRepository: CycleRepository,
    private readonly workspaceSettingsRepository: WorkspaceSettingsRepository,
  ) {}

  @PreAuthorize('read', Cycle)
  async neighbor(workspace: Workspace | null, next: boolean) {
    const { id, timezone } = requireWorkspace(workspace);
    const today = cycleDate(timezone).format('YYYY-MM-DD');
    return await createOnce(
      next ? nextSlot : previousSlot,
      async () =>
        await this.cycleRepository.findOne(
          {
            workspace: id,
            archivedAt: null,
            ...(next
              ? { closedAt: null, startDate: { $gt: today } }
              : {
                  $or: [
                    { closedAt: { $ne: null } },
                    { endDate: { $lt: today } },
                  ],
                }),
          },
          { orderBy: { number: next ? 'asc' : 'desc' } },
        ),
    );
  }

  @PreAuthorize('read', Cycle)
  async get(workspace: Workspace | null, id: string) {
    return await this.cycleRepository.findOneOrFail({
      workspace: requireWorkspace(workspace).id,
      id,
    });
  }

  // A mutation can return a reference owned by its already committed transaction.
  async loadAssignment(id: string) {
    const cycle = this.cycleRepository.getReference(id, { wrapped: true });
    return await cycle.load({ dataloader: true });
  }

  async lock(id: string) {
    RequestContext.delete(nextSlot);
    RequestContext.delete(previousSlot);
    return await this.workspaceRepository.findOneOrFail(id, {
      lockMode: LockMode.PESSIMISTIC_WRITE,
    });
  }

  @PreAuthorize('read', Cycle)
  async list(
    workspace: Workspace | null,
    args: CycleConnectionArgs,
    parentId = workspace?.id,
  ) {
    const { id } = requireWorkspace(workspace);
    return await CycleConnection.find(
      {
        ...args,
        orderBy: args.orderBy ?? {
          field: 'number',
          direction: OrderDirection.DESC,
        },
      },
      {
        where: {
          $and: [{ workspace: id }, { workspace: parentId }],
          ...(!args.includeArchived && { archivedAt: null }),
        },
      },
    );
  }

  @PreAuthorize('read', Cycle)
  async activeCycle(workspace: Workspace | null, parentId: string) {
    const current = requireWorkspace(workspace);
    if (
      current.id !== parentId ||
      !(await this.workspaceSettingsRepository.findOne({
        workspace: current.id,
        cyclesEnabled: true,
      }))
    ) {
      return null;
    }
    const today = cycleDate(current.timezone).format('YYYY-MM-DD');
    return await this.cycleRepository.findOne({
      workspace: current.id,
      archivedAt: null,
      closedAt: null,
      startDate: { $lte: today },
      endDate: { $gte: today },
    });
  }

  @PreAuthorize('read', Cycle)
  async getSettings(workspace: Workspace | null, parentId: string) {
    const { id } = requireWorkspace(workspace);
    if (id !== parentId) {
      throw new ForbiddenException(
        'Select this workspace to read its settings',
      );
    }
    return (
      (await this.workspaceSettingsRepository.findOne({ workspace: id })) ??
      this.workspaceSettingsRepository.createDefault(id)
    );
  }

  @PreAuthorize('write', Cycle)
  async updateSettings(
    workspace: Workspace | null,
    input: WorkspaceSettingsUpdateInput,
  ) {
    const { id } = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const locked = await this.lock(id);
      const settings = await this.loadOrCreateSettings(id);
      const wasLocked = settings.cyclesEnabled && settings.cycleLockToActive;
      const today = cycleDate(locked.timezone).format('YYYY-MM-DD');
      const {
        defaultIssueStatusId,
        moveUnscheduledToBacklog,
        firstCycleStartDate,
        ...changes
      } = input;
      if (defaultIssueStatusId !== undefined) {
        authorize('write', IssueStatus);
        settings.defaultIssueStatus =
          defaultIssueStatusId === null
            ? null
            : ref(
                await this.issueStatusService.defaultForWorkspace(
                  id,
                  defaultIssueStatusId,
                ),
              );
      }
      if (firstCycleStartDate !== undefined) {
        if (
          settings.cyclesEnabled ||
          !changes.cyclesEnabled ||
          changes.cycleStartDay !== undefined
        ) {
          throw new BadRequestException(
            'Choose a first date instead of a weekday only when enabling cycles',
          );
        }
        validateFirstDate(firstCycleStartDate, today);
        changes.cycleStartDay = new Date(firstCycleStartDate).getUTCDay();
      }
      const replan =
        (changes.cycleDuration !== undefined &&
          changes.cycleDuration !== settings.cycleDuration) ||
        (changes.cycleCooldownTime !== undefined &&
          changes.cycleCooldownTime !== settings.cycleCooldownTime);
      const scheduleChanged =
        !settings.cyclesEnabled ||
        (changes.upcomingCycleCount !== undefined &&
          changes.upcomingCycleCount !== settings.upcomingCycleCount);
      const shrink =
        changes.upcomingCycleCount !== undefined &&
        changes.upcomingCycleCount < settings.upcomingCycleCount;
      if (changes.triageEnabled === true) {
        await this.issueStatusService.ensureTriageStatus(locked);
      } else if (changes.triageEnabled === false) {
        authorize('write', IssueStatus);
      }
      this.workspaceSettingsRepository.assign(settings, changes);
      if (settings.cycleLockToActive) {
        if (changes.cycleIssueAutoAssignStarted !== undefined) {
          throw new BadRequestException(
            'Cannot set started assignment while active issues require a cycle',
          );
        }
        settings.cycleIssueAutoAssignStarted = false;
      }
      const enableLock =
        !wasLocked && settings.cyclesEnabled && settings.cycleLockToActive;
      if (moveUnscheduledToBacklog !== undefined && !enableLock) {
        throw new BadRequestException(
          'Move to backlog only when enabling the active cycle requirement',
        );
      }
      if (settings.cyclesEnabled && (scheduleChanged || replan || enableLock)) {
        const pending = await this.cycleRepository.find(
          { workspace: id, archivedAt: null, closedAt: null },
          { orderBy: { number: 'asc' } },
        );
        if (!pending.length && scheduleChanged) {
          pending.push(
            await this.cycleScheduleService.first(locked, {
              startDate:
                firstCycleStartDate ??
                nextCycleStart(addCycleDays(today, 1), settings.cycleStartDay),
              durationWeeks: settings.cycleDuration,
            }),
          );
        } else {
          if (shrink) {
            await this.cycleScheduleService.trim(pending, settings, today);
          }
          if (replan) {
            this.cycleScheduleService.replan(pending, settings, today);
          }
        }
        if (scheduleChanged) {
          await this.cycleScheduleService.plan(pending, settings, today);
        }
        if (enableLock && moveUnscheduledToBacklog !== undefined) {
          await this.cycleAssignmentService.applyActiveLock(
            locked,
            pending,
            moveUnscheduledToBacklog,
          );
        }
      } else if (input.cyclesEnabled === false) {
        const pending = await this.cycleRepository.find({
          workspace: id,
          archivedAt: null,
          closedAt: null,
        });
        const future = pending.filter((cycle) => cycle.startDate > today);
        await this.cycleAssignmentService.detach(id, future);
        for (const cycle of pending) {
          if (cycle.startDate > today) {
            this.em.remove(cycle);
          } else {
            if (cycle.endDate > today) {
              cycle.endDate = today;
            }
            this.cycleScheduleService.close(cycle, locked.timezone, new Date());
          }
        }
      }
      return settings;
    });
  }

  // Call only while holding the workspace write lock, including on first use.
  private async loadOrCreateSettings(id: string) {
    const existing = await this.workspaceSettingsRepository.findOne({
      workspace: id,
    });
    if (existing) {
      return existing;
    }
    const settings = this.workspaceSettingsRepository.createDefault(id);
    this.em.persist(settings);
    return settings;
  }

  @PreAuthorize('write', Cycle)
  async enable(
    workspace: Workspace | null,
    input: CyclesEnableInput,
  ): Promise<Cycle> {
    const current = requireWorkspace(workspace);
    return await this.em.transactional(async () => {
      const locked = await this.lock(current.id);
      const today = cycleDate(locked.timezone).format('YYYY-MM-DD');
      validateFirstDate(input.startDate, today);
      if (
        await this.cycleRepository.findOne({
          workspace: locked.id,
          archivedAt: null,
          closedAt: null,
        })
      ) {
        throw new ConflictException('Cycles are already enabled');
      }
      const settings = await this.loadOrCreateSettings(locked.id);
      settings.cyclesEnabled = true;
      settings.cycleDuration = input.durationWeeks;
      settings.cycleStartDay = new Date(input.startDate).getUTCDay();
      const first = await this.cycleScheduleService.first(locked, input);
      const pending = [first];
      await this.cycleScheduleService.plan(pending, settings, today);
      return first;
    });
  }

  async rollOverDueCycles(now = new Date()): Promise<void> {
    const workspaceIds = await this.cycleRepository.dueWorkspaceIds(now);
    for (const id of workspaceIds) {
      await this.em.transactional(
        async () => {
          const workspace = await this.workspaceRepository.findOne(id, {
            lockMode: LockMode.PESSIMISTIC_WRITE,
          });
          if (!workspace) {
            return;
          }
          const settings = await this.workspaceSettingsRepository.findOne({
            workspace: id,
          });
          if (!settings?.cyclesEnabled) {
            return;
          }
          const today = cycleDate(workspace.timezone, now).format('YYYY-MM-DD');
          const pending = await this.cycleRepository.find(
            { workspace: id, archivedAt: null, closedAt: null },
            {
              orderBy: { number: 'asc' },
              lockMode: LockMode.PESSIMISTIC_WRITE,
            },
          );
          const last = pending.at(-1);
          if (
            !last ||
            (last.endDate >= today &&
              !pending.some((c) => !c.startedAt && c.startDate <= today))
          ) {
            return;
          }
          await this.cycleScheduleService.plan(pending, settings, today);
          const target = pending.findLast((c) => c.startDate <= today);
          if (target) {
            await this.cycleScheduleService.start(
              workspace,
              target,
              now,
              false,
            );
          }
        },
        { clear: true },
      );
    }
  }
}
