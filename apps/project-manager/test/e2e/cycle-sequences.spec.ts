import * as fc from 'fast-check';

import { cycleAutomationSetup } from '../cycle-automation.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Weekly cycle transitions', () => {
  const ctx = createPostgresE2eContext();
  const setup = cycleAutomationSetup(ctx);
  const runWorker = () =>
    ctx.runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);

  it('enables a dated schedule and assignment rules in a single update', async () => {
    const { createAuthenticatedUser, createWorkspace } =
      createWorkspaceAuthHelpers(ctx);
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
    const owner = await createAuthenticatedUser('Schedule owner');
    const workspace = await createWorkspace(owner, 'Dated schedule');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const change = (input: Record<string, unknown>) =>
      ctx.gql(
        'mutation($input: WorkspaceSettingsUpdateInput!) {workspaceSettingsUpdate(input:$input){settings{cyclesEnabled cycleStartDay cycleIssueAutoAssignCompleted}}}',
        { ...scope, variables: { input } },
      );
    const start = { cyclesEnabled: true, firstCycleStartDate: day(2) };
    for (const input of [
      { firstCycleStartDate: day(2) },
      { ...start, cycleStartDay: 1 },
      { ...start, firstCycleStartDate: day(-1) },
      { ...start, firstCycleStartDate: day(366) },
    ]) {
      expect((await change(input)).body.errors[0].extensions.code).toBe(
        'BAD_REQUEST',
      );
    }
    const result = await change({
      ...start,
      cycleDuration: 1,
      cycleCooldownTime: 1,
      cycleIssueAutoAssignCompleted: false,
    });
    expectNoGraphQLErrors(result);
    expect(result.body.data.workspaceSettingsUpdate.settings).toEqual({
      cyclesEnabled: true,
      cycleStartDay: new Date(day(2)).getUTCDay(),
      cycleIssueAutoAssignCompleted: false,
    });
    expect((await change(start)).body.errors[0].extensions.code).toBe(
      'BAD_REQUEST',
    );
    const list = await ctx.gql(
      '{ currentWorkspace { nextCycle { startDate } } cycles(first: 3,orderBy:{field:NUMBER,direction:ASC}){edges{node{startDate}}} }',
      scope,
    );
    expectNoGraphQLErrors(list);
    expect(list.body.data.currentWorkspace.nextCycle.startDate).toBe(day(2));
    expect(list.body.data.cycles.edges).toEqual([
      { node: { startDate: day(2) } },
      { node: { startDate: day(16) } },
    ]);
  });

  it('moves unfinished work only when an enabled start is processed', async () => {
    const step = fc.constantFrom(
      'disable',
      'enable',
      'advance',
      'worker',
      'estimate',
    );
    await fc.assert(
      fc.property(
        fc.array(step, { minLength: 1, maxLength: 9 }),
        async (steps) => {
          const { start, save, shift, create, read, get } = await setup();
          await start({ cycleCooldownTime: 0, upcomingCycleCount: 12 });
          const open = await create('STARTED');
          const done = await create('COMPLETED');
          // Every enabled week consumes one number. A weekday restart waits a week.
          let enabled = true;
          let last = 1;
          let active: number | null = 1;
          let assigned = 1;
          // Always force a pending restart and drain the schedule, even after shrinking.
          for (const action of [
            'disable',
            'enable',
            ...steps,
            'enable',
            'advance',
            'worker',
            'worker',
          ]) {
            switch (action) {
              case 'disable':
              case 'enable':
                enabled = action === 'enable';
                await save({ cyclesEnabled: enabled });
                if (!enabled) {
                  active = null;
                }
                break;
              case 'advance':
                await shift(7, false);
                if (enabled) {
                  active = ++last;
                }
                break;
              case 'worker':
                await runWorker();
                if (active !== null) {
                  assigned = active;
                }
                break;
              case 'estimate':
                await save({ issueEstimationType: 'LINEAR' });
                break;
            }
            expect((await read()).activeCycle?.number ?? null).toBe(active);
            expect((await get(open.id)).cycle.number).toBe(assigned);
          }
          expect((await get(done.id)).cycle.number).toBe(1);
        },
      ),
      { numRuns: 8 },
    );
  });

  it('selects the first available cycle across archive orders and leaves existing work alone on replenishment', async () => {
    await fc.assert(
      fc.property(
        fc.shuffledSubarray([1, 2, 3], { minLength: 3 }),
        fc.boolean(),
        fc.constantFrom('UNSTARTED', 'STARTED'),
        async (order, early, status) => {
          const { save, read, create, edit, statusId, request, get } =
            await setup();
          await save({
            cyclesEnabled: true,
            cycleLockToActive: true,
            upcomingCycleCount: 3,
          });
          const periods: { node: { id: string; number: number } }[] = (
            await read()
          ).cycles.edges;
          if (early) {
            await request('mutation($id:ID!){cycleStartToday(id:$id){id}}', {
              id: periods[0].node.id,
            });
          }
          const available = new Set([1, 2, 3]);
          const issue = await create('BACKLOG');
          for (const number of order) {
            await request('mutation($id:ID!){cycleArchive(id:$id){id}}', {
              id: periods[number - 1].node.id,
            });
            available.delete(number);
            const target = available.size
              ? { number: Math.min(...available) }
              : null;
            expect(
              (await edit(issue.id, { statusId: statusId(status) })).cycle,
            ).toEqual(target);
            if (available.size) {
              await edit(issue.id, { statusId: statusId('BACKLOG') });
            }
          }
          await save({ issueEstimationType: 'LINEAR' });
          expect((await read()).cycles.edges).toHaveLength(0);
          await save({ upcomingCycleCount: 2 });
          expect((await get(issue.id)).cycle).toBeNull();
          expect((await create(status)).cycle.number).toBe(4);
        },
      ),
      { numRuns: 6 },
    );
  });
  it('keeps estimation and assignment edits independent of schedule order', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom('before', 'between', 'after'),
        fc.constantFrom(2, 3),
        async (when, number) => {
          const { save, request, read } = await setup();
          await save({ cyclesEnabled: true, upcomingCycleCount: 3 });
          const { cycles } = await read();
          const archive = async () =>
            await request('mutation($id:ID!){cycleArchive(id:$id){id}}', {
              id: cycles.edges[number - 1].node.id,
            });
          if (when === 'before') {
            await archive();
          }
          await request('mutation($id:ID!){cycleStartToday(id:$id){id}}', {
            id: cycles.edges[0].node.id,
          });
          if (when === 'between') {
            await archive();
          }
          await save({ cycleIssueAutoAssignCompleted: false });
          if (when === 'after') {
            await archive();
          }
          await save({ issueEstimationType: 'LINEAR' });
          const expected = [1, 2, 3].filter((n) => n !== number);
          expect(
            (await read()).cycles.edges.map(
              ({ node }: { node: { number: number } }) => node.number,
            ),
          ).toEqual(expected);
        },
      ),
      {
        numRuns: 4,
        examples: [
          ['before', 2],
          ['between', 3],
          ['after', 2],
        ],
      },
    );
  });

  it('serializes a settings write racing a pending rollover', async () => {
    const { start, save, shift, create, get } = await setup();
    await start({ cycleCooldownTime: 0 });
    const open = await create('STARTED');
    await save({ cyclesEnabled: false });
    await save({ cyclesEnabled: true });
    await shift(7, false);
    await Promise.all([
      runWorker(),
      save({ upcomingCycleCount: 4, issueEstimationType: 'LINEAR' }),
    ]);
    expect((await get(open.id)).cycle.number).toBe(2);
  });
});
