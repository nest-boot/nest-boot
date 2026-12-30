import { EntityManager, type ObjectQuery } from '@mikro-orm/core';
import { Workspace } from '@nest-boot/auth';
import {
  type ConnectionClass,
  type ConnectionResult,
  type Count,
  getConnectionFilterInput,
  getConnectionMetadata,
  OrderDirection,
  parseConnectionQuery,
} from '@nest-boot/graphql-connection';
import { JobService } from '@nest-boot/job-history';
import type { BaseJob } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';

import type { BulkPayload } from '../schemas/bulk-payload.schema.js';
import { assertValidFilterUuids } from '../utils/assert-valid-filter-uuids.util.js';
import { estimateBulkProgress } from '../utils/estimate-bulk-progress.util.js';
import { requireWorkspace } from '../utils/require-workspace.util.js';

export interface BulkExecution {
  payload: BulkPayload;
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
    private readonly jobService: JobService,
  ) {}

  async submit<T extends object>(
    producer: BaseJob,
    workspace: Workspace | null,
    args: { query?: string | null; filter?: object | null },
    options: {
      connection: ConnectionClass<T>;
      input?: object;
      validate?: () => string | null | undefined;
    },
  ) {
    requireWorkspace(workspace);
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
    const execution = await producer.add({
      ...(input && { input }),
      query: args.query ?? undefined,
      filter: getConnectionFilterInput(args.filter) ?? undefined,
    });
    return { job: await this.jobService.getJobOrThrow(execution) };
  }

  async execute<T extends { id: string }>(
    job: BulkExecution,
    connection: ConnectionClass<T>,
    prepare: (
      workspace: Workspace,
      criteria: { query?: string; filter?: ObjectQuery<T> },
    ) => BulkPlan<T>,
  ) {
    const workspace = RequestContext.getOrThrow(Workspace);
    const { query, filter } = job.payload;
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
      this.em.clear();
    }
    if (failed) {
      throw new Error('Some resources could not be processed');
    }
  }
}
