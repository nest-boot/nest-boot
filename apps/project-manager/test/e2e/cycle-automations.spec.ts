import { cycleAutomationSetup } from '../cycle-automation.fixture.js';
import { createPostgresE2eContext } from '../postgres-server.fixture.js';

describe('Workspace cycle automations', () => {
  const ctx = createPostgresE2eContext();
  const { runRetentionSchedules } = ctx;
  const setup = cycleAutomationSetup(ctx);

  it('keeps manual choices when resubmitting a status and keeps backlog unscheduled', async () => {
    const { start, create, edit, statusId, read } = await setup();
    await start();
    const cycleId: string = (await read()).cycles.edges[1].node.id;
    const backlog = await create('BACKLOG');
    expect(
      (await edit(backlog.id, { statusId: statusId('BACKLOG'), cycleId }))
        .cycle,
    ).toBeNull();
    expect((await edit(backlog.id, { cycleId })).cycle.number).toBe(2);
    const done = await create('COMPLETED');
    expect((await edit(done.id, { cycleId })).cycle.number).toBe(2);
    expect((await edit(done.id, { title: 'keep' })).cycle.number).toBe(2);
    const completed = { statusId: statusId('COMPLETED') };
    expect((await edit(done.id, completed)).cycle.number).toBe(2);
    expect((await edit(done.id, { ...completed, cycleId })).cycle.number).toBe(
      2,
    );
    expect(
      (await edit(done.id, { ...completed, cycleId: null })).cycle,
    ).toBeNull();
  });

  it('defaults scheduled work to Unstarted even when triage is enabled', async () => {
    const { start, read, request, create } = await setup();
    await start();
    const { activeCycle }: { activeCycle: { id: string } } = await read();
    const submit = async () =>
      (
        await request(
          `mutation {issueCreate(input:{title:"Scheduled",cycleId:"${activeCycle.id}"}){status{type} cycle{id}}}`,
        )
      ).issueCreate;
    const expected = {
      status: { type: 'UNSTARTED' },
      cycle: { id: activeCycle.id },
    };
    expect(await submit()).toEqual(expected);
    await request(
      'mutation { workspaceSettingsUpdate(input: {triageEnabled: true}) { settings { triageEnabled } } }',
    );
    expect(await submit()).toEqual(expected);
    expect((await create('BACKLOG', activeCycle.id)).cycle).toBeNull();
  });

  it('keeps the first weekday strictly in the future when replanning before kickoff', async () => {
    const { read, save, create } = await setup();
    await save({
      cyclesEnabled: true,
      cycleStartDay: new Date().getUTCDay(),
      cycleDuration: 1,
    });
    const before = await read();
    expect(before.activeCycle).toBeNull();
    await save({ cycleDuration: 2 });
    const after = await read();
    expect(after.activeCycle).toBeNull();
    expect(after.cycles).toEqual(before.cycles);
    expect((await create('STARTED')).cycle).toBeNull();
    expect((await create('COMPLETED')).cycle).toBeNull();
  });
  it('carries open work exactly once when starting a re-enabled schedule early', async () => {
    const { start, save, read, get, create, request, shift } = await setup();
    await start();
    const open = await create('STARTED');
    const todo = await create('UNSTARTED', (await read()).activeCycle.id);
    const done = await create('COMPLETED');
    await save({ cyclesEnabled: false });
    await save({ cyclesEnabled: true });
    await shift(1);
    const next = (await read()).cycles.edges[1].node;
    await request('mutation($id:ID!){cycleStartToday(id:$id){id}}', {
      id: next.id,
    });
    for (const issue of [open, todo]) {
      expect((await get(issue.id)).cycle.number).toBe(2);
    }
    expect((await get(done.id)).cycle.number).toBe(1);
    await shift(7);
    expect((await get(open.id)).cycle.number).toBe(2);
  });
  it.each([{}, { upcomingCycleCount: 3 }])(
    'rolls over a restarted schedule despite settings changes before the worker %o',
    async (extra) => {
      const { save, create, shift, start, get, read } = await setup();
      await start({ cycleCooldownTime: 0 });
      const open = await create('STARTED');
      await save({ cyclesEnabled: false });
      await save({ cyclesEnabled: true });
      await shift(7, false);
      await save({ issueEstimationType: 'LINEAR', ...extra });
      await runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
      expect((await read()).activeCycle.number).toBe(2);
      expect((await get(open.id)).cycle.number).toBe(2);
    },
  );
  it.each(['edit', 'shift'])(
    'starts the first upcoming cycle today by %s',
    async (method) => {
      const { save, request, read } = await setup();
      await save({
        cyclesEnabled: true,
        cycleStartDay: new Date().getUTCDay(),
      });
      const id: string = (await read()).cycles.edges[0].node.id;
      if (method === 'edit') {
        await request(
          'mutation($id:ID!, $input: CycleUpdateInput!){cycleUpdate(id:$id,input:$input){id}}',
          { id, input: { startDate: new Date().toISOString().slice(0, 10) } },
        );
      } else {
        await request(
          'mutation($input:CycleShiftAllInput!){cycleShiftAll(input:$input){id}}',
          { input: { id, daysToShift: -7 } },
        );
      }
      expect((await read()).activeCycle.id).toBe(id);
    },
  );
  it.each(['shift', 'start'])(
    'keeps the schedule unchanged on unrelated settings writes after %s',
    async (method) => {
      const { save, read, request } = await setup();
      await save({
        cyclesEnabled: true,
        cycleStartDay: new Date().getUTCDay(),
        upcomingCycleCount: 3,
      });
      const id: string = (await read()).cycles.edges[0].node.id;
      if (method === 'shift') {
        await request(
          'mutation($input:CycleShiftAllInput!){cycleShiftAll(input:$input){id}}',
          { input: { id, daysToShift: -7 } },
        );
      } else {
        await request('mutation($id:ID!){cycleStartToday(id:$id){id}}', { id });
      }
      expect((await read()).cycles.edges).toHaveLength(3);
      await save(
        method === 'shift'
          ? { issueEstimationType: 'LINEAR' }
          : { cycleIssueAutoAssignCompleted: false },
      );
      const after = await read();
      expect(after.cycles.edges).toHaveLength(3);
      await request('mutation($id:ID!){cycleArchive(id:$id){id}}', {
        id: after.cycles.edges[2].node.id,
      });
      await save({ issueEstimationType: 'EXPONENTIAL' });
      expect((await read()).cycles.edges).toHaveLength(2);
    },
  );
  it('keeps active work unscheduled under the lock when all cycles are archived', async () => {
    const { save, read, request, create, edit, statusId } = await setup();
    await save({
      cyclesEnabled: true,
      cycleLockToActive: true,
      upcomingCycleCount: 1,
    });
    await request('mutation($id:ID!){cycleArchive(id:$id){id}}', {
      id: (await read()).cycles.edges[0].node.id,
    });
    expect((await read()).cycles.edges).toHaveLength(0);
    const todo = await create('UNSTARTED');
    expect(todo.cycle).toBeNull();
    expect((await create('STARTED')).cycle).toBeNull();
    expect(
      (await edit(todo.id, { statusId: statusId('STARTED') })).cycle,
    ).toBeNull();
    await save({ cycleLockToActive: false });
    await save({ cycleLockToActive: true, moveUnscheduledToBacklog: false });
    expect((await read()).settings.cycleLockToActive).toBe(true);
    await save({ upcomingCycleCount: 2 });
    expect((await create('STARTED')).cycle.number).toBe(2);
  });
  it('leaves an archived schedule empty until the upcoming count changes', async () => {
    const { save, read, request } = await setup();
    await save({ cyclesEnabled: true, upcomingCycleCount: 1 });
    await request('mutation($id:ID!){cycleArchive(id:$id){id}}', {
      id: (await read()).cycles.edges[0].node.id,
    });
    await save({ issueEstimationType: 'LINEAR', upcomingCycleCount: 1 });
    await runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
    expect((await read()).cycles.edges).toHaveLength(0);
    await save({ upcomingCycleCount: 2 });
    expect((await read()).cycles.edges).toMatchObject([
      { node: { number: 2 } },
      { node: { number: 3 } },
    ]);
  });
  it('replenishes after the last available cycle ends and rolls once', async () => {
    const { save, read, start, request, create, get, shift } = await setup();
    await start({ cycleCooldownTime: 0, upcomingCycleCount: 1 });
    const open = await create('STARTED');
    await request('mutation($id:ID!){cycleArchive(id:$id){id}}', {
      id: (await read()).cycles.edges[1].node.id,
    });
    await save({ cycleIssueAutoAssignCompleted: false });
    await shift(0);
    expect((await read()).cycles.edges).toHaveLength(1);
    await shift(7);
    expect((await get(open.id)).cycle.number).toBe(3);
    await shift(0);
    expect((await read()).cycles.edges).toMatchObject([
      { node: { number: 1 } },
      { node: { number: 3 } },
      { node: { number: 4 } },
    ]);
  });
  it.each(['cooldown', 'unprocessed start'])(
    'retains pending work when disabling during %s',
    async (scenario) => {
      const { save, start, create, shift, get, read, edit } = await setup();
      await start();
      const firstId: string = (await read()).activeCycle.id;
      const open = await create('STARTED');
      const done = await create('COMPLETED');
      if (scenario === 'unprocessed start') {
        await save({ cyclesEnabled: false });
        await save({ cyclesEnabled: true });
      }
      await shift(7, false);
      const second =
        scenario === 'unprocessed start' ? await create('STARTED') : null;
      if (second) {
        expect(second.cycle.number).toBe(2);
      }
      await save({ cyclesEnabled: false });
      await save({ cyclesEnabled: true });
      await shift(7);
      const expected = scenario === 'cooldown' ? 2 : 3;
      expect((await read()).activeCycle.number).toBe(expected);
      expect((await get(open.id)).cycle.number).toBe(expected);
      expect((await get(done.id)).cycle.number).toBe(1);
      if (second) {
        expect((await get(second.id)).cycle.number).toBe(expected);
      }
      // A later manual assignment to the original cycle must survive a retry and the next start.
      await edit(open.id, { cycleId: firstId });
      await shift(0);
      expect((await get(open.id)).cycle.number).toBe(1);
      await shift(14);
      expect((await read()).activeCycle.number).toBe(expected + 1);
      expect((await get(open.id)).cycle.number).toBe(1);
    },
  );
  it.each(['edit', 'shift', 'start'])(
    'resumes at the previous closing instant via %s',
    async (method) => {
      const { save, start, shift, read, request, create, get } = await setup();
      await start();
      const open = await create('STARTED');
      await shift(2);
      await save({ cyclesEnabled: false });
      await save({
        cyclesEnabled: true,
        cycleStartDay: new Date().getUTCDay(),
      });
      const id: string = (await read()).cycles.edges[1].node.id;
      if (method === 'edit') {
        await request(
          'mutation($id:ID!, $input:CycleUpdateInput!){cycleUpdate(id:$id,input:$input){id}}',
          { id, input: { startDate: new Date().toISOString().slice(0, 10) } },
        );
      } else if (method === 'shift') {
        await request(
          'mutation($input:CycleShiftAllInput!){cycleShiftAll(input:$input){id}}',
          { input: { id, daysToShift: -7 } },
        );
      } else {
        await request('mutation($id:ID!){cycleStartToday(id:$id){id}}', { id });
      }
      const [a, b] = (
        await request(
          '{cycles(first:2,orderBy:{field:NUMBER,direction:ASC}){edges{node{startsAt endsAt}}}}',
        )
      ).cycles.edges;
      expect(b.node.startsAt).toEqual(a.node.endsAt);
      expect((await get(open.id)).cycle.number).toBe(2);
    },
  );
  it('catches up from a disabled cycle even after missing a full cycle', async () => {
    const { save, start, create, get, shift } = await setup();
    await start({ cycleCooldownTime: 0 });
    const open = await create('STARTED');
    await save({ cyclesEnabled: false });
    await save({ cyclesEnabled: true });
    expect((await get(open.id)).cycle.number).toBe(1);
    await shift(14);
    expect((await get(open.id)).cycle.number).toBe(3);
  });

  it('assigns on entry only, preserves manual choices and observes cooldown boundaries', async () => {
    const { read, save, create, edit, get, shift, start, statusId } =
      await setup();
    expect(await read()).toMatchObject({
      activeCycle: null,
      cycles: { edges: [] },
      settings: {
        cycleIssueAutoAssignStarted: true,
        cycleIssueAutoAssignCompleted: true,
        cycleLockToActive: false,
      },
    });
    await start({
      cycleIssueAutoAssignStarted: false,
      cycleIssueAutoAssignCompleted: false,
    });
    const { activeCycle, cycles } = await read();
    expect(activeCycle).toEqual(cycles.edges[0].node);
    const unscheduled = await create('STARTED');
    expect(unscheduled.cycle).toBeNull();
    await save({ cycleIssueAutoAssignStarted: true });
    expect((await edit(unscheduled.id, { title: 'Renamed' })).cycle).toBeNull();
    expect((await create('UNSTARTED')).cycle).toBeNull();
    expect((await create('COMPLETED')).cycle).toBeNull();
    const todo = await create('BACKLOG');
    expect(
      (await edit(todo.id, { statusId: statusId('STARTED') })).cycle.number,
    ).toBe(1);
    const scheduled = await create('STARTED', cycles.edges[1].node.id);
    expect(scheduled.cycle.number).toBe(2);
    await save({ cycleIssueAutoAssignCompleted: true });
    expect(
      (await edit(scheduled.id, { statusId: statusId('COMPLETED') })).cycle
        .number,
    ).toBe(1);
    expect((await create('COMPLETED')).cycle.number).toBe(1);
    const deferred = await create('STARTED');
    const finished = await create('STARTED');
    await shift(7);
    expect((await read()).activeCycle).toBeNull();
    expect((await create('STARTED')).cycle).toBeNull();
    expect((await create('COMPLETED')).cycle).toBeNull();
    expect(
      (await edit(unscheduled.id, { statusId: statusId('COMPLETED') })).cycle,
    ).toBeNull();
    await edit(deferred.id, { statusId: statusId('BACKLOG') });
    await edit(finished.id, { statusId: statusId('COMPLETED') });
    await save({ cycleLockToActive: true });
    expect((await create('UNSTARTED')).cycle.number).toBe(2);
    await shift(7);
    expect((await read()).activeCycle.number).toBe(2);
    expect((await get(todo.id)).cycle.number).toBe(2);
    expect((await get(deferred.id)).cycle).toBeNull();
    expect((await get(finished.id)).cycle.number).toBe(1);
    expect(
      (await edit(finished.id, { statusId: statusId('UNSTARTED') })).cycle
        .number,
    ).toBe(2);
    await save({ cyclesEnabled: false });
    expect((await read()).activeCycle).toBeNull();
    expect((await create('STARTED')).cycle).toBeNull();
  });

  it('replans dates in place and only trims trailing unused cycles', async () => {
    const { save, request, create, get, start, edit } = await setup();
    const schedule = async () =>
      (
        await request(
          `{cycles(first:10,orderBy:{field:NUMBER,direction:ASC}){edges{node{id number startDate endDate startsAt endsAt}}}}`,
        )
      ).cycles.edges;
    await start({ upcomingCycleCount: 4 });
    const before = await schedule();
    const future = before[2].node.id;
    const issue = await create('STARTED', future);
    await save({
      upcomingCycleCount: 1,
      cycleDuration: 2,
      cycleCooldownTime: 0,
    });
    const after = await schedule();
    expect(after).toHaveLength(3);
    expect(after[2].node.id).toBe(future);
    expect(after[0].node.endsAt).toEqual(after[1].node.startsAt);
    expect(after[1].node.endsAt).toEqual(after[2].node.startsAt);
    expect(
      Date.parse(after[1].node.startsAt) - Date.parse(after[0].node.startsAt),
    ).toBe(14 * 86400000);
    expect((await get(issue.id)).cycle.number).toBe(3);
    const backlog = await create('BACKLOG');
    await edit(backlog.id, { cycleId: future });
    expect(await get(backlog.id)).toMatchObject({
      status: { type: 'UNSTARTED' },
      cycle: { number: 3 },
    });
  });

  it('skips today when restarting by weekday after a same-day closure', async () => {
    const { save, start, read, request } = await setup();
    await start();
    await save({ cyclesEnabled: false });
    await save({ cyclesEnabled: true });
    expect((await read()).activeCycle).toBeNull();
    const { cycles } = await request(
      '{cycles(first:2,orderBy:{field:NUMBER,direction:ASC}){edges{node{startDate}}}}',
    );
    const [before, after] = cycles.edges;
    expect(
      Date.parse(after.node.startDate) - Date.parse(before.node.startDate),
    ).toBe(7 * 86400000);
  });

  it('resumes at the same-day cutoff and carries open work without touching completed work', async () => {
    const { save, request, create, get, start } = await setup();
    await start();
    const open = await create('STARTED');
    const done = await create('COMPLETED');
    await save({ cyclesEnabled: false });
    await request(
      'mutation($input:CyclesEnableInput!){cyclesEnable(input:$input){id}}',
      {
        input: {
          startDate: new Date().toISOString().slice(0, 10),
          durationWeeks: 1,
        },
      },
    );
    const result = await request(
      '{cycles(first:2,orderBy:{field:NUMBER,direction:ASC}){edges{node{startsAt endsAt}}}}',
    );
    const [previous, current] = result.cycles.edges;
    expect(previous.node.endsAt).toBe(current.node.startsAt);
    expect((await get(open.id)).cycle.number).toBe(2);
    expect((await get(done.id)).cycle.number).toBe(1);
  });

  it('handles both choices for existing active issues and enforces the lock on writes', async () => {
    const { request, save, create, edit, get, start, statusId } = await setup();
    const started = await create('STARTED');
    const todo = await create('UNSTARTED');
    const done = await create('COMPLETED');
    const archived = await create('UNSTARTED');
    await request('mutation ($id: ID!) { issueArchive(id: $id) { id } }', {
      id: archived.id,
    });
    await start({ cycleLockToActive: true });
    expect((await get(started.id)).cycle).toBeNull();
    expect((await get(todo.id)).cycle).toBeNull();
    await save({ cycleLockToActive: false });
    expect(
      await save({ cycleLockToActive: true, moveUnscheduledToBacklog: false }),
    ).toMatchObject({
      cycleLockToActive: true,
      cycleIssueAutoAssignStarted: false,
    });
    expect((await get(started.id)).cycle.number).toBe(1);
    expect((await get(todo.id)).cycle.number).toBe(1);
    expect((await get(done.id)).cycle).toBeNull();
    const restored = await request(
      'mutation ($id: ID!) { issueUnarchive(id: $id) { cycle { number } } }',
      { id: archived.id },
    );
    expect(restored.issueUnarchive.cycle.number).toBe(1);
    const history = await request(
      'query ($id: ID!) { currentWorkspace { activeCycle { id } } issue(id: $id) { history(first: 1) { edges { node { cycleId changedFields } } } } }',
      { id: started.id },
    );
    const change = history.issue.history.edges[0].node;
    expect(change.cycleId).toBe(history.currentWorkspace.activeCycle.id);
    expect(change.changedFields).toContain('cycle');
    expect((await edit(todo.id, { cycleId: null })).cycle).toBeNull();
    expect(
      (await edit(todo.id, { statusId: statusId('UNSTARTED') })).cycle,
    ).toBeNull();
    const backlog = await create('BACKLOG');
    expect(backlog.cycle).toBeNull();
    expect(
      (await edit(backlog.id, { statusId: statusId('UNSTARTED') })).cycle
        .number,
    ).toBe(1);
    await save({ cycleLockToActive: false });
    const unassigned = await create('STARTED');
    await save({ cycleLockToActive: true, moveUnscheduledToBacklog: true });
    expect(await get(unassigned.id)).toMatchObject({
      cycle: null,
      startedAt: null,
      status: { type: 'BACKLOG' },
    });
    expect((await get(started.id)).cycle.number).toBe(1);
  });
});
