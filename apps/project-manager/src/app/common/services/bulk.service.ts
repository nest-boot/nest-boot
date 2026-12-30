import { EntityManager, type ObjectQuery } from '@mikro-orm/core';
import {
  AuthAbility,
  createAuthDatabaseSession,
  getAuthAbility,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberRepository,
  WorkspaceMemberType,
  WorkspaceRepository,
} from '@nest-boot/auth';
import {
  type ConnectionClass,
  type ConnectionResult,
  type Count,
  getConnectionFilterInput,
  getConnectionMetadata,
  OrderDirection,
  parseConnectionQuery,
} from '@nest-boot/graphql-connection';
import { JobEntity, JobStatus } from '@nest-boot/job-history';
import type { BaseJob } from '@nest-boot/queue';
import {
  formatTimezoneOffset,
  RequestContext,
} from '@nest-boot/request-context';
import {
  BadRequestException,
  HttpException,
  Injectable,
  type Type,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';

import type { BulkData } from '../schemas/bulk-data.schema.js';
import { assertValidFilterUuids } from '../utils/assert-valid-filter-uuids.util.js';
import { estimateBulkProgress } from '../utils/estimate-bulk-progress.util.js';
import { requireWorkspace } from '../utils/require-workspace.util.js';

export type BulkPermission = [Type, BulkData['grants'][number]['operation']];

export interface BulkExecution {
  data: BulkData;
  updateProgress: (value: number) => Promise<void>;
}

interface Page {
  first: number;
  after?: string;
  orderBy: { field: 'id'; direction: OrderDirection };
}

interface BulkPlan<T> {
  count: () => Promise<Count>;
  page: (page: Page) => Promise<ConnectionResult<T>>;
  eligible?: (row: T) => boolean;
  apply: (id: string) => Promise<unknown>;
}

@Injectable()
export class BulkService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
  ) {}

  async submit<T extends object>(
    producer: BaseJob,
    workspace: Workspace | null,
    args: { query?: string | null; filter?: object | null },
    options: {
      connection: ConnectionClass<T>;
      permissions: BulkPermission[];
      input?: object;
      validate?: () => string | null | undefined;
    },
  ) {
    const current = requireWorkspace(workspace);
    const ability = getAuthAbility();
    const grants = options.permissions.map(([subject, operation]) => {
      if (subject === WorkspaceMember) {
        const target = this.workspaceMemberRepository.create(
          { workspace: current, type: WorkspaceMemberType.USER },
          { partial: true, persist: false },
        );
        ability.authorize(operation, target);
      } else {
        ability.authorizeUnrestricted(operation, subject);
      }
      return { subject: subject.name, operation };
    });
    const { input } = options;
    if (!args.query?.trim() && !Object.keys(args.filter ?? {}).length) {
      throw new BadRequestException(
        'Supply a selection before starting a bulk operation',
      );
    }
    if (input && !Object.values(input).some((value) => value !== undefined)) {
      throw new BadRequestException('Supply at least one change');
    }
    // Validate the effective selection without fetching or counting its rows.
    assertValidFilterUuids(args.filter, ['id'], args.query, ['id']);

    parseConnectionQuery(
      options.validate ? options.validate() : args.query,
      getConnectionMetadata(options.connection),
    );
    const data = producer.dataSchema.parse({
      workspaceId: current.id,
      memberId: RequestContext.get(WorkspaceMember)?.id,
      grants,
      input,
      query: args.query ?? undefined,
      filter: getConnectionFilterInput(args.filter) ?? undefined,
      timezone: RequestContext.getTimezone(),
    });
    const execution = await producer.add(data);
    if (!execution.id) {
      throw new Error('The bulk queue returned no job ID');
    }
    // A queue event may have already created a newer snapshot for this execution.
    // eslint-disable-next-line nest-boot/database-prefer-repository, nest-boot/database-prefer-unit-of-work -- Job History keeps its repository private. Insert only if the worker has not won the race.
    const job = await this.em.upsert(
      JobEntity,
      {
        queue: execution.queueName,
        name: execution.name,
        jobId: execution.id,
        createdAt: new Date(execution.timestamp),
        data: { workspaceId: current.id },
        status: JobStatus.WAITING,
        progress: 0,
      },
      { onConflictFields: ['queue', 'jobId'], onConflictAction: 'ignore' },
    );
    return { job };
  }

  async execute<T extends { id: string }>(
    job: BulkExecution,
    connection: ConnectionClass<T>,
    subjects: Type[],
    prepare: (
      workspace: Workspace,
      criteria: { query?: string; filter?: ObjectQuery<T> },
    ) => BulkPlan<T>,
  ) {
    const { workspaceId, memberId, timezone, timezoneOffset } = job.data;
    // The queue creates a fresh request context for each job.
    const em = this.em.fork({
      useContext: true,
      session: createAuthDatabaseSession({
        authenticated: true,
        workspaceId,
        selectedWorkspaceId: workspaceId,
        memberId,
      }),
    });
    RequestContext.set(EntityManager, em);
    if (timezone !== undefined) {
      RequestContext.setTimezone(timezone);
    } else if (timezoneOffset !== undefined) {
      RequestContext.setTimezone(formatTimezoneOffset(timezoneOffset));
    }

    const ability = new AuthAbility(
      job.data.grants.map(({ subject, operation }) => {
        const entity = subjects.find((candidate) => candidate.name === subject);
        if (!entity) {
          throw new Error('Unknown bulk permission subject');
        }
        return {
          action: operation,
          subject: [entity, subject],
          ...(entity === WorkspaceMember && {
            conditions: { workspaceId, type: WorkspaceMemberType.USER },
          }),
        };
      }),
    );
    RequestContext.set(AuthAbility, ability);
    const workspace = await this.workspaceRepository.findOneOrFail(workspaceId);
    RequestContext.set(Workspace, workspace);
    if (memberId) {
      RequestContext.set(
        WorkspaceMember,
        this.workspaceMemberRepository.getReference(memberId),
      );
    }

    const { query, filter } = job.data;
    const load = prepare(workspace, {
      query,
      filter:
        filter &&
        getConnectionMetadata(connection).filterQuerySchema.parse(filter),
    });
    let processed = 0;
    let total: Count | undefined;
    let progress = 0;
    let failed = false;
    let after: string | undefined;
    for (;;) {
      const { edges, pageInfo } = await load.page({
        first: 100,
        after,
        orderBy: { field: 'id', direction: OrderDirection.ASC },
      });
      if (
        pageInfo.hasNextPage &&
        (!pageInfo.endCursor || pageInfo.endCursor === after)
      ) {
        throw new Error('Bulk selection cursor did not advance');
      }
      if (pageInfo.hasNextPage && !total) {
        total = await load.count();
      }
      for (const { node } of edges) {
        if (load.eligible && !load.eligible(node)) {
          continue;
        }
        processed++;
        try {
          await load.apply(node.id);
        } catch (error) {
          if (
            !(error instanceof GraphQLError) &&
            !(error instanceof HttpException && error.getStatus() < 500)
          ) {
            throw error;
          }
          failed = true;
        }
      }
      const next =
        pageInfo.hasNextPage && total
          ? estimateBulkProgress(processed, total)
          : 100;
      if (next > progress) {
        progress = next;
        await job.updateProgress(progress);
      }
      if (!pageInfo.hasNextPage) {
        break;
      }
      after = pageInfo.endCursor ?? undefined;
      em.clear();
    }
    if (failed) {
      throw new Error('Some resources could not be processed');
    }
  }
}
