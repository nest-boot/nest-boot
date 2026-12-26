import { EntityRepository, Repository } from '@nest-boot/database';

import { Cycle } from '../entities/cycle.entity.js';
import type { CycleScope } from '../interfaces/cycle-scope.interface.js';

/**
 * Builds matching aggregate expressions for live and historical cycle scope.
 * @param defaultWeight - Weight for missing estimates, or null for issue counts.
 * @returns SQL columns for the cycle totals.
 */
function scopeColumns(defaultWeight: number | null) {
  // Only fixed SQL fragments enter the aggregate. Null selects issue counts.
  const weight =
    defaultWeight === null
      ? '1'
      : defaultWeight === 0
        ? 'coalesce(i.estimate,0)'
        : 'coalesce(i.estimate,1)';
  return `
 count(i.id)::int as count,
 count(i.id) filter(where i.started_at is not null and i.completed_at is null)::int as "startedCount",
 count(i.completed_at)::int as completed,
 coalesce(sum(${weight}) filter(where i.id is not null),0)::int as scope,
 coalesce(sum(${weight}) filter(where i.completed_at is not null),0)::int as done,
 coalesce(sum(${weight}) filter(where i.started_at is not null and i.completed_at is null),0)::int as started`;
}

@Repository(Cycle)
export class CycleRepository extends EntityRepository<Cycle> {
  async atClose(cycle: Cycle, defaultWeight: number | null) {
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Select each issue's last revision before the exclusive end, including moves out.
    const [row] = await this.em.execute<
      (CycleScope & { unfinished: string[] })[]
    >(
      `with latest as (
        select distinct on (source_id) source_id,id,cycle_id,archived_at,trashed_at,canceled_at,completed_at,started_at,estimate from issue_history
        where workspace_id=? and created_at < ?
          and source_id in (select source_id from issue_history where workspace_id=? and cycle_id=?)
        order by source_id, created_at desc, id desc
      )
      select ${scopeColumns(defaultWeight)},
        coalesce(array_agg(source_id) filter(where completed_at is null),'{}') as unfinished
      from latest i where cycle_id=? and archived_at is null and trashed_at is null and canceled_at is null`,
      [
        cycle.workspace.id,
        cycle.closedAt,
        cycle.workspace.id,
        cycle.id,
        cycle.id,
      ],
    );
    return row;
  }

  async totals(workspace: string, defaultWeight: number | null) {
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- One aggregate per workspace avoids issuing a count per cycle in a connection.
    const rows = await this.em.execute<(CycleScope & { id: string })[]>(
      `select i.cycle_id as id, ${scopeColumns(defaultWeight)} from issue i
    where workspace_id=? and cycle_id is not null and archived_at is null and trashed_at is null and canceled_at is null group by i.cycle_id`,
      [workspace],
    );
    return new Map(rows.map((row) => [row.id, row]));
  }

  async daily(
    cycle: Cycle,
    timezone: string,
    until: string,
    defaultWeight: number | null,
  ) {
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Each historical state applies until the next change, including a move out of this cycle.
    return await this.em.execute<CycleScope[]>(
      `with versions as (
      select h.*, lead(created_at) over(partition by source_id order by created_at,id) as next_at
      from issue_history h where h.workspace_id=? and h.source_id in
        (select source_id from issue_history where workspace_id=? and cycle_id=?)
    ), days as (
      select (d+interval '1 day') at time zone ? as boundary from generate_series(?::timestamp, ?::timestamp - interval '1 day', interval '1 day') d
    )
    select ${scopeColumns(defaultWeight)} from days left join versions i on i.cycle_id=? and i.created_at<boundary and (i.next_at is null or i.next_at>=boundary)
       and i.archived_at is null and i.trashed_at is null and i.canceled_at is null
    group by boundary order by boundary`,
      [
        cycle.workspace.id,
        cycle.workspace.id,
        cycle.id,
        timezone,
        cycle.startDate,
        until,
        cycle.id,
      ],
    );
  }

  /**
   * Selects schedules with unprocessed starts or an ended period without a successor.
   * @param now - Worker clock instant.
   * @returns Candidate workspace IDs to recheck under the workspace lock.
   */
  async dueWorkspaceIds(now: Date) {
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Aggregate by each workspace's local day before acquiring any write locks.
    const rows = await this.em.execute<{ workspace_id: string }[]>(
      `with schedules as (
        select s.workspace_id,
               (?::timestamptz at time zone w.timezone)::date as today
        from workspace_settings s join workspace w on w.id = s.workspace_id
        where s.cycles_enabled
      )
      select c.workspace_id
      from cycle c join schedules s on s.workspace_id = c.workspace_id
      where c.closed_at is null and c.archived_at is null
      group by c.workspace_id
      having bool_or(c.start_date <= s.today and c.started_at is null)
          or bool_and(c.end_date < s.today)`,
      [now.toISOString()],
    );
    return rows.map((row) => row.workspace_id);
  }
}
