import { advanceCycleDays } from '../cycle-automation.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Cycle planning and reporting', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    createWorkspaceApiKey,
    addWorkspaceMember,
    workspaceIssueStatuses,
  } = createWorkspaceAuthHelpers(ctx);
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const setup = async () => {
    const owner = await createAuthenticatedUser('Cycle planner');
    const workspace = await createWorkspace(owner, 'Planning');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const statuses = await workspaceIssueStatuses(scope);
    const request = (query: string, variables: Record<string, unknown> = {}) =>
      ctx.gql(query, { ...scope, variables });
    const run = async (
      query: string,
      variables: Record<string, unknown> = {},
    ) => {
      const result = await request(query, variables);
      expectNoGraphQLErrors(result);
      return result.body.data;
    };
    const {
      cyclesEnable: { id },
    }: { cyclesEnable: { id: string } } = await run(
      `mutation{cyclesEnable(input:{startDate:"${day(0)}",durationWeeks:1}){id}}`,
    );
    const create = async (
      type: string,
      estimate: number | null = 1,
      cycleId = id,
    ) => {
      const status = statuses.find((item) => item.type === type);
      assert(status);
      return (
        await run(
          `mutation{issueCreate(input:{title:"${type}",estimate:${String(estimate)},statusId:"${status.id}",cycleId:"${cycleId}"}){id cycle{number}}}`,
        )
      ).issueCreate;
    };
    const periods = async () =>
      (
        await run(
          '{cycles(first:10,orderBy:{field:NUMBER,direction:ASC}){edges{node{id number startDate endDate}}}}',
        )
      ).cycles.edges.map(({ node }: { node: { id: string } }) => node) as {
        id: string;
        number: number;
        startDate: string;
        endDate: string;
      }[];
    return { id, run, request, create, periods, workspace, owner };
  };
  it('reads live totals after each root mutation, including a change in weighting', async () => {
    const { id, create, run } = await setup();
    const issue: { id: string } = await create('UNSTARTED', 3);
    expect(
      await run(`mutation {
      before:cycleUpdate(id:"${id}",input:{name:"A"}){scope defaultIssueEstimate}
      enable:workspaceSettingsUpdate(input:{issueEstimationType:FIBONACCI}){settings{issueEstimationType}}
      edit:issueUpdate(id:"${issue.id}",input:{estimate:8}){estimate}
      after:cycleUpdate(id:"${id}",input:{name:"B"}){scope defaultIssueEstimate}
    }`),
    ).toMatchObject({
      before: { scope: 1, defaultIssueEstimate: null },
      after: { scope: 8, defaultIssueEstimate: 1 },
    });
  });

  it('resolves the same cycle across consecutive issue edits in one operation', async () => {
    const { id, create, run } = await setup();
    await run(
      'mutation{workspaceSettingsUpdate(input:{issueEstimationType:FIBONACCI}){settings{cyclesEnabled}}}',
    );
    const issue: { id: string } = await create('UNSTARTED');
    expect(
      await run(`mutation {
      first:issueUpdate(id:"${issue.id}",input:{estimate:3}){estimate cycle{id scope}}
      second:issueUpdate(id:"${issue.id}",input:{estimate:8}){estimate cycle{id scope}}
    }`),
    ).toEqual({
      first: { estimate: 3, cycle: { id, scope: 3 } },
      second: { estimate: 8, cycle: { id, scope: 8 } },
    });
  });

  it('estimates upcoming capacity from active workspace users before the first close', async () => {
    const { owner, workspace, periods, run } = await setup();
    const [active, next] = await periods();
    const query = `{current:cycle(id:"${active.id}"){capacity} next:cycle(id:"${next.id}"){capacity capacityBasedOnMembers}}`;
    expect(await run(query)).toMatchObject({
      current: { capacity: null },
      next: { capacity: 5, capacityBasedOnMembers: true },
    });
    const member = await createAuthenticatedUser('Second planner');
    const joined = await addWorkspaceMember(owner, workspace.id, member.email);
    expect((await run(query)).next.capacity).toBe(10);
    await run(
      'mutation($id:ID!){workspaceMemberUpdate(id:$id,input:{status:DISABLED}){id}}',
      { id: joined.id },
    );
    expect((await run(query)).next.capacity).toBe(5);
    await run(
      'mutation{workspaceSettingsUpdate(input:{cycleDuration:2,issueEstimationType:FIBONACCI}){settings{cycleDuration}}}',
    );
    expect((await run(query)).next.capacity).toBe(10);
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Reporter without member access',
      permissions: [
        'CYCLE__READ',
        'ISSUE__READ',
        'ISSUE_STATUS__READ',
        'ISSUE_HISTORY__READ',
      ],
    });
    const restricted = await ctx.gql(query, {
      workspaceId: workspace.id,
      bearerToken: key.apiKey,
    });
    expectNoGraphQLErrors(restricted);
    expect(restricted.body.data.next).toEqual({
      capacity: null,
      capacityBasedOnMembers: false,
    });
  });
  it('allows live progress without exposing history to a restricted key', async () => {
    const { id, owner, workspace, create } = await setup();
    await create('STARTED');
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Live progress',
      permissions: ['CYCLE__READ', 'ISSUE__READ', 'ISSUE_STATUS__READ'],
    });
    const query = (fields: string) =>
      ctx.gql(`{cycle(id:"${id}"){${fields}}}`, {
        workspaceId: workspace.id,
        bearerToken: key.apiKey,
      });
    const live = await query('scope progress');
    expectNoGraphQLErrors(live);
    expect(live.body.data.cycle).toEqual({ scope: 1, progress: 0.25 });
    for (const field of [
      'scopeHistory',
      'capacity',
      'capacityBasedOnMembers',
      'uncompletedIssuesUponClose(first:1){edges{node{id}}}',
    ]) {
      const result = await query(field);
      expect(result.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }
  });
  it('shifts a suffix in calendar days without changing IDs or overlapping previous work', async () => {
    const { run, request, periods } = await setup();
    const [active, next, last] = await periods();
    const shift =
      'mutation($input:CycleShiftAllInput!){cycleShiftAll(input:$input){id}}';
    await run(shift, { input: { id: next.id, daysToShift: 2 } });
    expect(await periods()).toEqual([
      active,
      { ...next, startDate: day(9), endDate: day(15) },
      { ...last, startDate: day(16), endDate: day(22) },
    ]);
    expect(
      (await run('{currentWorkspace{settings{cycleStartDay}}}'))
        .currentWorkspace.settings.cycleStartDay,
    ).toBe(new Date(day(9)).getUTCDay());
    for (const input of [
      { id: active.id, daysToShift: 1 },
      { id: next.id, daysToShift: -3 },
      { id: next.id, daysToShift: 366 },
    ]) {
      expect((await request(shift, { input })).body.errors).toBeTruthy();
    }
    expect((await periods())[1].startDate).toBe(day(9));
  });
  it('falls back to counts when the whole cycle has zero points', async () => {
    const { run, id, create } = await setup();
    await run(
      'mutation{workspaceSettingsUpdate(input:{issueEstimationType:LINEAR,issueEstimationAllowZero:true}){settings{cyclesEnabled}}}',
    );
    await create('STARTED', 0);
    expect((await run(`{cycle(id:"${id}"){progress scope}}`)).cycle).toEqual({
      progress: 0.25,
      scope: 0,
    });
  });
  it('counts issues when disabled, then weights zero and missing estimates separately', async () => {
    const { run, id, create } = await setup();
    const settings = async (input: string) =>
      await run(
        `mutation{workspaceSettingsUpdate(input:{${input}}){settings{cyclesEnabled}}}`,
      );
    await settings('issueEstimationAllowZero:true');
    await create('COMPLETED', 5);
    await create('UNSTARTED', 0);
    await create('STARTED', null);
    const report = async () =>
      (await run(`{cycle(id:"${id}"){progress scope defaultIssueEstimate}}`))
        .cycle;
    expect(await report()).toEqual({
      progress: 1.25 / 3,
      scope: 3,
      defaultIssueEstimate: null,
    });
    await settings('issueEstimationType:LINEAR');
    expect(await report()).toEqual({
      progress: 5.25 / 6,
      scope: 6,
      defaultIssueEstimate: 1,
    });
    await settings('defaultIssueEstimate:0');
    expect(await report()).toEqual({
      progress: 0.999,
      scope: 5,
      defaultIssueEstimate: 0,
    });
    await settings('cyclesEnabled:false');
    await settings('issueEstimationType:NOT_USED');
    expect(await report()).toEqual({
      progress: 1.25 / 3,
      scope: 3,
      defaultIssueEstimate: null,
    });
  });
  it('keeps closure scope and outstanding membership stable after rollover', async () => {
    const { run, id, create } = await setup();
    await run(
      'mutation{workspaceSettingsUpdate(input:{issueEstimationType:FIBONACCI}){settings{cyclesEnabled}}}',
    );
    const open: { id: string } = await create('STARTED', 5);
    await create('UNSTARTED');
    await create('COMPLETED', 2);
    await create('CANCELED', 10);
    const report = async () =>
      (
        await run(
          `{cycle(id:"${id}"){progress scopeHistory completedScopeHistory inProgressScopeHistory issueCountHistory completedIssueCountHistory issues(first:10){edges{node{id}}} uncompletedIssuesUponClose(first:10){edges{node{id}}}}}`,
        )
      ).cycle;
    expect((await report()).progress).toBeCloseTo(3.25 / 8);
    await run(
      'mutation{workspaceSettingsUpdate(input:{cyclesEnabled:false}){settings{cyclesEnabled}}}',
    );
    const closed = await report();
    expect(closed).toMatchObject({
      scopeHistory: [8],
      completedScopeHistory: [2],
      inProgressScopeHistory: [5],
      issueCountHistory: [3],
      completedIssueCountHistory: [1],
    });
    expect(closed.uncompletedIssuesUponClose.edges).toHaveLength(2);
    await run(
      `mutation{cyclesEnable(input:{startDate:"${day(0)}",durationWeeks:1}){id}}`,
    );
    const schedule = await run(
      '{cycles(first:1,orderBy:{field:NUMBER,direction:DESC}){edges{node{capacity capacityBasedOnMembers}}}}',
    );
    expect(schedule.cycles.edges[0].node).toEqual({
      capacity: 2,
      capacityBasedOnMembers: false,
    });
    expect((await create('COMPLETED')).cycle.number).toBe(1);
    const after = await report();
    expect(after.uncompletedIssuesUponClose).toEqual(
      closed.uncompletedIssuesUponClose,
    );
    expect(after.uncompletedIssuesUponClose.edges).toContainEqual({
      node: { id: open.id },
    });
    expect(after.issues.edges).toHaveLength(3);
    expect(after.scopeHistory).toEqual([8]);
  });
  it('reads daily scope from issue history while preserving closed period boundaries', async () => {
    const { workspace, id, create, run } = await setup();
    await create('STARTED');
    await advanceCycleDays(ctx, workspace.id, 2);
    await ctx.migrationOrm.em.execute(
      "update issue_history set created_at=(?::date+interval '1 hour') at time zone 'UTC' where workspace_id=?",
      [day(-1), workspace.id],
    );
    await run(
      'mutation{workspaceSettingsUpdate(input:{cyclesEnabled:false}){settings{cyclesEnabled}}}',
    );
    const report = async () =>
      (
        await run(
          'query($id:ID!){cycle(id:$id){startsAt endsAt scopeHistory inProgressScopeHistory issueCountHistory}}',
          { id },
        )
      ).cycle;
    const before = await report();
    expect(before.startsAt).toBe(day(-2) + 'T00:00:00.000Z');
    expect(before.scopeHistory).toEqual([0, 1, 1]);
    await ctx.migrationOrm.em.execute(
      "update workspace set timezone='America/Los_Angeles' where id=?",
      [workspace.id],
    );
    const changed = await report();
    expect(changed.startsAt).toEqual(before.startsAt);
    expect(changed.endsAt).toEqual(before.endsAt);
  });

  it('keeps the last calendar day intact after a cooldown edit and rollover', async () => {
    const { id, workspace, run, create } = await setup();
    await run(
      'mutation{workspaceSettingsUpdate(input:{cycleCooldownTime:1,issueEstimationType:FIBONACCI}){settings{cyclesEnabled}}}',
    );
    const issue: { id: string } = await create('UNSTARTED', 3);
    const last = async () =>
      (await run(`{cycle(id:"${id}"){scopeHistory}}`)).cycle.scopeHistory.at(
        -1,
      );
    await advanceCycleDays(ctx, workspace.id, 7);
    expect(await last()).toBe(3);
    await run(
      `mutation{issueUpdate(id:"${issue.id}",input:{estimate:8}){estimate}}`,
    );
    await advanceCycleDays(ctx, workspace.id, 7);
    await ctx.runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
    expect(await last()).toBe(3);
  });
  it('keeps yesterday’s scope after an issue moves out today', async () => {
    const { run, create, id, workspace } = await setup();
    await run(
      'mutation{workspaceSettingsUpdate(input:{issueEstimationType:LINEAR}){settings{cyclesEnabled}}}',
    );
    const issue: { id: string } = await create('STARTED', 3);
    await advanceCycleDays(ctx, workspace.id, 1);
    await run(
      `mutation{issueUpdate(id:"${issue.id}",input:{cycleId:null}){id}}`,
    );
    expect(
      (
        await run(
          `{cycle(id:"${id}"){scope completedScope inProgressScope scopeHistory inProgressScopeHistory}}`,
        )
      ).cycle,
    ).toEqual({
      scope: 0,
      completedScope: 0,
      inProgressScope: 0,
      scopeHistory: [3],
      inProgressScopeHistory: [3],
    });
  });
  it('closes an active cycle and moves open work when the next start is edited to today', async () => {
    const { periods, create, run, workspace } = await setup();
    const [, next] = await periods();
    const open: { id: string } = await create('STARTED');
    await advanceCycleDays(ctx, workspace.id, 2);
    await run(
      'mutation($id:ID!, $input:CycleUpdateInput!){cycleUpdate(id:$id,input:$input){id}}',
      { id: next.id, input: { startDate: day(0) } },
    );
    expect((await periods())[0].endDate).toBe(day(-1));
    expect(
      await run(
        'query($id:ID!){issue(id:$id){cycle{id}} currentWorkspace{activeCycle{id}}}',
        { id: open.id },
      ),
    ).toMatchObject({
      issue: { cycle: { id: next.id } },
      currentWorkspace: { activeCycle: { id: next.id } },
    });
  });
  it('leaves at least two days when advancing the following start', async () => {
    const { periods, request, run } = await setup();
    const [, next] = await periods();
    const query =
      'mutation($id:ID!, $input:CycleUpdateInput!){cycleUpdate(id:$id,input:$input){id}}';
    expect(
      (await request(query, { id: next.id, input: { startDate: day(1) } })).body
        .errors,
    ).toBeTruthy();
    await run(query, { id: next.id, input: { startDate: day(2) } });
    expect((await periods())[0].endDate).toBe(day(1));
  });
  it('increments numbered cycle names while preserving other names and stable cycle numbers', async () => {
    const { periods, run } = await setup();
    const [first, next] = await periods();
    const rename = async (id: string, name: string) =>
      await run(
        'mutation($id:ID!, $name:String!){cycleUpdate(id:$id,input:{name:$name}){id}}',
        { id, name },
      );
    const names = async () =>
      (
        await run(
          '{cycles(first:6,orderBy:{field:NUMBER,direction:ASC}){edges{node{name}}}}',
        )
      ).cycles.edges.map(
        ({ node }: { node: { name: string | null } }) => node.name,
      );
    await rename(first.id, 'Release 009');
    expect(await names()).toEqual([
      'Release 009',
      'Release 010',
      'Release 011',
    ]);
    await rename(next.id, 'Custom');
    await rename(first.id, 'Release 015');
    expect(await names()).toEqual(['Release 015', 'Custom', 'Release 016']);
    await run(
      'mutation{workspaceSettingsUpdate(input:{upcomingCycleCount:3}){settings{cyclesEnabled}}}',
    );
    expect(await names()).toEqual([
      'Release 015',
      'Custom',
      'Release 016',
      'Release 017',
    ]);
    await rename(first.id, 'Launch');
    expect(await names()).toEqual([
      'Launch',
      'Custom',
      'Release 016',
      'Release 017',
    ]);
    expect((await periods()).map((p) => p.number)).toEqual([1, 2, 3, 4]);
  });
  it('archives a cycle without archiving its issues or reusing its number', async () => {
    const { periods, create, run, request } = await setup();
    const last = (await periods())[2];
    const issue: { id: string } = await create('UNSTARTED', 1, last.id);
    await run(`mutation{cycleArchive(id:"${last.id}"){archivedAt}}`);
    expect(
      (await run(`{issue(id:"${issue.id}"){cycle{id} archivedAt}}`)).issue,
    ).toEqual({ cycle: null, archivedAt: null });
    expect((await periods()).map((p) => p.number)).toEqual([1, 2]);
    await run(
      'mutation{workspaceSettingsUpdate(input:{cycleDuration:2,issueEstimationType:LINEAR}){settings{cyclesEnabled}}}',
    );
    await ctx.runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
    expect((await periods()).map((p) => p.number)).toEqual([1, 2]);
    await run(
      'mutation{workspaceSettingsUpdate(input:{upcomingCycleCount:3}){settings{cyclesEnabled}}}',
    );
    expect((await periods()).map((p) => p.number)).toEqual([1, 2, 4, 5]);
    expect(
      (
        await request(
          `mutation{issueUpdate(id:"${issue.id}",input:{cycleId:"${last.id}"}){id}}`,
        )
      ).body.errors,
    ).toBeTruthy();
  });
});
