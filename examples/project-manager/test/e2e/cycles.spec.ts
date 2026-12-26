import {
  advanceCycleDays,
  cycleAutomationSetup,
} from '../cycle-automation.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const enable = `mutation ($input: CyclesEnableInput!) {
  cyclesEnable(input: $input) { id number startDate endDate durationWeeks startsAt endsAt }
}`;
const list = `query {
  cycles(first: 10, orderBy: { field: NUMBER, direction: ASC }) {
    edges { node { id number startDate endDate closedAt isPast isPrevious isNext isFuture isActive } }
  }
}`;
const create = `mutation ($input: IssueCreateInput!) {
  issueCreate(input: $input) { id cycle { id number } }
}`;
const update = `mutation ($id: ID!, $input: IssueUpdateInput!) {
  issueUpdate(id: $id, input: $input) { id cycle { id number } }
}`;

describe('Workspace cycles (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, runRetentionSchedules } = ctx;
  const runWorker = () =>
    runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
    addWorkspaceMember,
  } = createWorkspaceAuthHelpers(ctx);

  it('closes the schedule, preserves issues and counts a future first cycle once', async () => {
    const owner = await createAuthenticatedUser('Settings owner');
    const workspace = await createWorkspace(owner, 'Schedule');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const fields =
      'cyclesEnabled cycleDuration cycleCooldownTime cycleStartDay upcomingCycleCount';
    const read = `{ currentWorkspace { settings { ${fields} } } }`;
    const save = `mutation ($input: WorkspaceSettingsUpdateInput!) {
      workspaceSettingsUpdate(input: $input) { settings { ${fields} } }
    }`;
    const change = (input: Record<string, unknown>) =>
      gql(save, { ...scope, variables: { input } });
    const defaults = await gql(read, scope);
    expectNoGraphQLErrors(defaults);
    expect(defaults.body.data.currentWorkspace.settings).toEqual({
      cyclesEnabled: false,
      cycleDuration: 2,
      cycleCooldownTime: 0,
      cycleStartDay: 1,
      upcomingCycleCount: 2,
    });
    expect(
      await ctx.migrationOrm.em.execute(
        'select id from workspace_settings where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([]);
    for (const input of [
      { cycleDuration: 0 },
      { cycleCooldownTime: 4 },
      { cycleStartDay: 7 },
      { upcomingCycleCount: 0 },
      { upcomingCycleCount: 5 },
      { cyclesEnabled: null },
    ]) {
      expect((await change(input)).body.errors[0].extensions.code).toBe(
        'BAD_USER_INPUT',
      );
    }
    expect(
      (
        await change({
          cycleLockToActive: true,
          cycleIssueAutoAssignStarted: true,
        })
      ).body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
    const today = new Date();
    const input = {
      cyclesEnabled: true,
      cycleDuration: 1,
      cycleCooldownTime: 1,
      cycleStartDay: today.getUTCDay(),
      upcomingCycleCount: 2,
    };
    const enabled = await change(input);
    expectNoGraphQLErrors(enabled);
    expect(enabled.body.data.workspaceSettingsUpdate.settings).toEqual(input);
    expect(
      (await gql(read, scope)).body.data.currentWorkspace.settings,
    ).toEqual(input);
    const upcoming = (await gql(list, scope)).body.data.cycles.edges;
    expect(upcoming).toHaveLength(2);
    expect(upcoming[0].node).toMatchObject({
      startDate: new Date(today.getTime() + 7 * 86400000)
        .toISOString()
        .slice(0, 10),
      isActive: false,
      isNext: true,
    });
    expectNoGraphQLErrors(
      await gql('mutation($id:ID!){cycleStartToday(id:$id){id}}', {
        ...scope,
        variables: { id: upcoming[0].node.id },
      }),
    );
    await runWorker();
    const cycles = (await gql(list, scope)).body.data.cycles.edges;
    expect(cycles).toHaveLength(2);
    expect(cycles[0].node.startDate).toBe(today.toISOString().slice(0, 10));
    expect(
      Date.parse(cycles[1].node.startDate) -
        Date.parse(upcoming[0].node.startDate),
    ).toBe(14 * 86400000);
    const status = (await workspaceIssueStatuses(scope)).find(
      (item) => item.type === 'UNSTARTED',
    );
    assert(status);
    const assigned = await gql(create, {
      ...scope,
      variables: {
        input: {
          title: 'Future work',
          statusId: status.id,
          cycleId: cycles[1].node.id,
        },
      },
    });
    expectNoGraphQLErrors(assigned);
    expectNoGraphQLErrors(await change({ cyclesEnabled: false }));
    await runWorker();
    const history = (await gql(list, scope)).body.data.cycles.edges;
    expect(history).toHaveLength(1);
    expect(history[0].node).toMatchObject({
      id: cycles[0].node.id,
      isActive: false,
      isPrevious: true,
      isPast: true,
      endDate: today.toISOString().slice(0, 10),
    });
    expect(history[0].node.closedAt).toBeTruthy();
    const preserved = await gql(
      'query ($id: ID!) { issue(id:$id) { title cycle { id } } }',
      {
        ...scope,
        variables: { id: assigned.body.data.issueCreate.id },
      },
    );
    expect(preserved.body.data.issue).toEqual({
      title: 'Future work',
      cycle: null,
    });
    expectNoGraphQLErrors(
      await change({
        cyclesEnabled: true,
        upcomingCycleCount: 1,
        cycleStartDay: (input.cycleStartDay + 1) % 7,
      }),
    );
    const resumed = (await gql(list, scope)).body.data.cycles.edges;
    expect(resumed).toHaveLength(2);
    expect(resumed[1].node).toMatchObject({
      number: 2,
      isFuture: true,
      isNext: true,
    });
    expect(resumed[1].node.id).not.toBe(cycles[1].node.id);
    await advanceCycleDays(ctx, workspace.id, 1);
    await runWorker();
    const replenished = (await gql(list, scope)).body.data.cycles.edges;
    expect(replenished).toHaveLength(3);
    expect(replenished[1].node.isActive).toBe(true);
    expect(replenished[2].node.isNext).toBe(true);
  });

  it('edits future dates, protects closed dates and rolls open work into an early start', async () => {
    const owner = await createAuthenticatedUser('Cycle editor');
    const workspace = await createWorkspace(owner, 'Date changes');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
    expectNoGraphQLErrors(
      await gql(enable, {
        ...scope,
        variables: { input: { startDate: day(0), durationWeeks: 1 } },
      }),
    );
    const read = async () => (await gql(list, scope)).body.data.cycles.edges;
    const [first, second, third] = await read();
    const edit = (id: string, input: Record<string, unknown>) =>
      gql(
        'mutation ($id:ID!, $input:CycleUpdateInput!){cycleUpdate(id:$id,input:$input){name description startDate endDate}}',
        { ...scope, variables: { id, input } },
      );
    const start = (id: string) =>
      gql('mutation ($id:ID!){cycleStartToday(id:$id){isActive isNext}}', {
        ...scope,
        variables: { id },
      });
    expect((await start(third.node.id)).body.errors).toBeTruthy();
    expectNoGraphQLErrors(await edit(first.node.id, { endDate: day(4) }));
    expect((await read())[0].node.endDate).toBe(day(4));
    expectNoGraphQLErrors(await edit(first.node.id, { endDate: day(6) }));
    expect(
      (await edit(first.node.id, { startDate: day(1) })).body.errors,
    ).toBeTruthy();
    for (const input of [
      { startDate: day(-1) },
      { startDate: day(0) },
      { endDate: day(5) },
      { endDate: day(20) },
    ]) {
      expect((await edit(second.node.id, input)).body.errors).toBeTruthy();
    }
    expect((await start(second.node.id)).body.errors).toBeTruthy();
    expectNoGraphQLErrors(await edit(second.node.id, { startDate: day(6) }));
    expect((await read())[0].node.endDate).toBe(day(5));
    const details = {
      name: 'Launch',
      description: 'Ship it',
      startDate: day(8),
      endDate: day(15),
    };
    const updated = await edit(second.node.id, details);
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.cycleUpdate).toEqual(details);
    expect((await read())[2].node.startDate).toBe(day(16));
    const statuses = await workspaceIssueStatuses(scope);
    const ids = [];
    for (const type of ['STARTED', 'COMPLETED']) {
      const status = statuses.find((item) => item.type === type);
      assert(status);
      const created = await gql(create, {
        ...scope,
        variables: {
          input: { title: type, statusId: status.id, cycleId: first.node.id },
        },
      });
      ids.push(created.body.data.issueCreate.id);
    }
    const end = await gql(
      'mutation ($id:ID!){cycleEndToday(id:$id){endDate isActive}}',
      { ...scope, variables: { id: first.node.id } },
    );
    expect(end.body.data.cycleEndToday).toEqual({
      endDate: day(0),
      isActive: true,
    });
    await ctx.migrationOrm.em.execute(
      "update cycle set start_date = start_date - 1, started_at = started_at - interval '1 day' where id = ?",
      [first.node.id],
    );
    const started = await start(second.node.id);
    expectNoGraphQLErrors(started);
    expect(started.body.data.cycleStartToday).toEqual({
      isActive: true,
      isNext: false,
    });
    expect((await start(second.node.id)).body.errors).toBeTruthy();
    expect(
      (await edit(first.node.id, { startDate: day(2) })).body.errors,
    ).toBeTruthy();
    const cycles = await read();
    expect(cycles[0].node).toMatchObject({
      isPrevious: true,
      isPast: true,
      isActive: false,
    });
    expect(cycles[1].node).toMatchObject({
      isActive: true,
      startDate: day(0),
      endDate: day(15),
    });
    expect(cycles[2].node.isNext).toBe(true);
    for (const [i, id] of ids.entries()) {
      const issue = await gql('query ($id:ID!){issue(id:$id){cycle{number}}}', {
        ...scope,
        variables: { id },
      });
      expect(issue.body.data.issue.cycle.number).toBe(i === 0 ? 2 : 1);
    }
  });

  it('scopes scheduling, membership, filters and assignments to the workspace', async () => {
    const owner = await createAuthenticatedUser('Cycles owner');
    const member = await createAuthenticatedUser('Cycles member');
    const workspace = await createWorkspace(owner, 'Planning');
    await addWorkspaceMember(owner, workspace.id, member.email);
    const other = await createWorkspace(owner, 'Other planning');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const memberScope = { ...scope, cookies: member.cookies };
    const foreign = { ...scope, workspaceId: other.id };
    const startDate = new Date().toISOString().slice(0, 10);
    const variables = { input: { startDate, durationWeeks: 2 } };
    const settingsDenied = await gql(
      'mutation { workspaceSettingsUpdate(input: { cyclesEnabled: true }) { settings { cyclesEnabled } } }',
      memberScope,
    );
    expect(settingsDenied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const denied = await gql(enable, { ...memberScope, variables });
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const invalid = await gql(enable, {
      ...scope,
      variables: { input: { startDate, durationWeeks: 9 } },
    });
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    const enabled = await gql(enable, { ...scope, variables });
    expectNoGraphQLErrors(enabled);
    const cycleId = enabled.body.data.cyclesEnable.id as string;
    expect(enabled.body.data.cyclesEnable).toMatchObject({
      number: 1,
      durationWeeks: 2,
      startDate,
    });
    expect(
      (await gql(enable, { ...scope, variables })).body.errors,
    ).toBeDefined();
    expect(enabled.body.data.cyclesEnable.startsAt).toBe(
      `${startDate}T00:00:00.000Z`,
    );
    expect(
      Date.parse(enabled.body.data.cyclesEnable.endsAt) -
        Date.parse(enabled.body.data.cyclesEnable.startsAt),
    ).toBe(14 * 86400000);
    const settingsQuery =
      '{ currentWorkspace { settings { cyclesEnabled cycleStartDay } } }';
    expect(
      (await gql(settingsQuery, memberScope)).body.data.currentWorkspace
        .settings,
    ).toEqual({
      cyclesEnabled: true,
      cycleStartDay: new Date(startDate).getUTCDay(),
    });
    expect(
      (await gql(settingsQuery, foreign)).body.data.currentWorkspace.settings
        .cyclesEnabled,
    ).toBe(false);
    const cycles = await gql(list, memberScope);
    expectNoGraphQLErrors(cycles);
    expect(cycles.body.data.cycles.edges).toHaveLength(3);
    expect((await gql(list, foreign)).body.data.cycles.edges).toEqual([]);
    for (const operation of [
      'cycleUpdate(id:$id,input:{name:"Foreign"})',
      'cycleArchive(id:$id)',
      'cycleShiftAll(input:{id:$id,daysToShift:1})',
      'cycleEndToday(id:$id)',
      'cycleStartToday(id:$id)',
    ]) {
      const mutation = 'mutation ($id:ID!){' + operation + '{id}}';
      const variables = { id: cycleId };
      const denied = await gql(mutation, { ...memberScope, variables });
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
      const outside = await gql(mutation, { ...foreign, variables });
      expect(outside.body.errors).toBeTruthy();
    }
    const [foreignStatus] = await workspaceIssueStatuses(foreign);
    const crossWorkspace = await gql(create, {
      ...foreign,
      variables: {
        input: { title: 'Outside', statusId: foreignStatus.id, cycleId },
      },
    });
    expect(crossWorkspace.body.errors[0].extensions.code).toBe('BAD_REQUEST');

    const status = (await workspaceIssueStatuses(scope)).find(
      (item) => item.type === 'UNSTARTED',
    );
    assert(status);
    const created = await gql(create, {
      ...memberScope,
      variables: {
        input: { title: 'Scheduled', statusId: status.id, cycleId },
      },
    });
    expectNoGraphQLErrors(created);
    const id = created.body.data.issueCreate.id;
    expect(created.body.data.issueCreate.cycle.id).toBe(cycleId);
    const filter = { cycle_id: { $eq: cycleId } };
    const filtered = await gql(
      `query ($filter: IssueFilter, $query: String) {
      issues(first: 5, filter: $filter) { edges { node { id } } }
      issuesCount(query: $query) { count }
    }`,
      { ...memberScope, variables: { filter, query: `cycle_id:${cycleId}` } },
    );
    expectNoGraphQLErrors(filtered);
    expect(filtered.body.data).toEqual({
      issues: { edges: [{ node: { id } }] },
      issuesCount: { count: 1 },
    });

    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'No cycle access',
      permissions: ['ISSUE__WRITE', 'ISSUE_HISTORY__READ'],
    });
    for (const query of [
      list,
      settingsQuery,
      '{ currentWorkspace { activeCycle { id } } }',
      '{ currentWorkspace { cycles(first: 1) { edges { node { id } } } } }',
      'query ($id: ID!) { issue(id: $id) { cycle { id } } }',
      'query ($id: ID!) { issue(id: $id) { history(first: 1) { edges { node { cycleId } } } } }',
      'query ($filter: IssueFilter) { issuesCount(filter: $filter) { count } }',
    ]) {
      const restricted = await gql(query, {
        workspaceId: workspace.id,
        bearerToken: key.apiKey,
        variables: { id, filter },
      });
      expect(restricted.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }

    const cannotClear = await gql(update, {
      workspaceId: workspace.id,
      bearerToken: key.apiKey,
      variables: { id, input: { cycleId: null } },
    });
    expect(cannotClear.body.errors[0].extensions.code).toBe('FORBIDDEN');
    for (const next of [null, cycles.body.data.cycles.edges[1].node.id]) {
      const result = await gql(update, {
        ...memberScope,
        variables: { id, input: { cycleId: next } },
      });
      expectNoGraphQLErrors(result);
      expect(result.body.data.issueUpdate.cycle?.id ?? null).toBe(next);
    }
  });

  it('catches up after downtime, preserves finished work and records one rollover per open issue', async () => {
    const {
      start,
      read,
      request,
      create: createIssue,
      shift,
    } = await cycleAutomationSetup(ctx)();
    await start({ cycleCooldownTime: 0, upcomingCycleCount: 2 });
    const cycleId: string = (await read()).activeCycle.id;
    const ids = new Map<string, string>();
    for (const type of ['STARTED', 'UNSTARTED', 'COMPLETED', 'CANCELED']) {
      ids.set(type, (await createIssue(type, cycleId)).id);
    }
    await request('mutation ($id: ID!) { issueArchive(id: $id) { id } }', {
      id: ids.get('UNSTARTED'),
    });
    await shift(35);
    await runWorker();
    const { edges } = (await request(list)).cycles;
    expect(edges).toHaveLength(8);
    expect(edges[4].node.closedAt).toBeTruthy();
    expect(edges[5].node).toMatchObject({
      startDate: new Date().toISOString().slice(0, 10),
      number: 6,
      closedAt: null,
    });
    for (const [type, id] of ids) {
      const { issue } = await request(
        `query ($id: ID!) {
        issue(id: $id) {
          cycle { number }
          history(first: 10) { edges { node { changedFields cycleId actor { id } } } }
        }
      }`,
        { id },
      );
      expect(issue.cycle.number).toBe(type === 'STARTED' ? 6 : 1);
      if (type === 'STARTED') {
        expect(issue.history.edges).toHaveLength(2);
        expect(issue.history.edges[0].node).toEqual({
          cycleId: edges[5].node.id,
          changedFields: ['cycle'],
          actor: null,
        });
        expect(issue.history.edges[1].node.cycleId).toBe(cycleId);
        const expired = await request(update, { id, input: { cycleId } });
        expect(expired.issueUpdate.cycle.id).toBe(cycleId);
      }
    }
  });
});
