import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const enable = `mutation ($input: EnableCyclesInput!) {
  enableCycles(input: $input) { id number startDate endDate durationWeeks startsAt endsAt }
}`;
const list = `query {
  cycles(first: 10, orderBy: { field: NUMBER, direction: ASC }) {
    edges { node { id number startDate endDate closedAt } }
  }
}`;
const create = `mutation ($input: CreateIssueInput!) {
  createIssue(input: $input) { id cycle { id number } }
}`;
const update = `mutation ($id: ID!, $input: UpdateIssueInput!) {
  updateIssue(id: $id, input: $input) { id cycle { id number } }
}`;

describe('Workspace cycles (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, runRetentionSchedules } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
    addWorkspaceMember,
  } = createWorkspaceAuthHelpers(ctx);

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
    const denied = await gql(enable, { ...memberScope, variables });
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const invalid = await gql(enable, {
      ...scope,
      variables: { input: { startDate, durationWeeks: 9 } },
    });
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    const enabled = await gql(enable, { ...scope, variables });
    expectNoGraphQLErrors(enabled);
    const cycleId = enabled.body.data.enableCycles.id as string;
    expect(enabled.body.data.enableCycles).toMatchObject({
      number: 1,
      durationWeeks: 2,
      startDate,
    });
    expect(
      (await gql(enable, { ...scope, variables })).body.errors,
    ).toBeDefined();
    expect(enabled.body.data.enableCycles.startsAt).toBe(
      `${startDate}T00:00:00.000Z`,
    );
    expect(
      Date.parse(enabled.body.data.enableCycles.endsAt) -
        Date.parse(enabled.body.data.enableCycles.startsAt),
    ).toBe(14 * 86400000);
    const cycles = await gql(list, memberScope);
    expectNoGraphQLErrors(cycles);
    expect(cycles.body.data.cycles.edges).toHaveLength(4);
    expect((await gql(list, foreign)).body.data.cycles.edges).toEqual([]);
    const [foreignStatus] = await workspaceIssueStatuses(foreign);
    const crossWorkspace = await gql(create, {
      ...foreign,
      variables: {
        input: { title: 'Outside', statusId: foreignStatus.id, cycleId },
      },
    });
    expect(crossWorkspace.body.errors[0].extensions.code).toBe('BAD_REQUEST');

    const [status] = await workspaceIssueStatuses(scope);
    const created = await gql(create, {
      ...memberScope,
      variables: {
        input: { title: 'Scheduled', statusId: status.id, cycleId },
      },
    });
    expectNoGraphQLErrors(created);
    const id = created.body.data.createIssue.id;
    expect(created.body.data.createIssue.cycle.id).toBe(cycleId);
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
      expect(result.body.data.updateIssue.cycle?.id ?? null).toBe(next);
    }
  });

  it('catches up after downtime, preserves finished work and records one rollover per open issue', async () => {
    const owner = await createAuthenticatedUser('Rollover owner');
    const workspace = await createWorkspace(owner, 'Rollover');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const startDate = new Date().toISOString().slice(0, 10);
    const enabled = await gql(enable, {
      ...scope,
      variables: { input: { startDate, durationWeeks: 1 } },
    });
    expectNoGraphQLErrors(enabled);
    const cycleId = enabled.body.data.enableCycles.id as string;
    const statuses = await workspaceIssueStatuses(scope);
    const ids = new Map<string, string>();
    for (const type of ['STARTED', 'UNSTARTED', 'COMPLETED', 'CANCELED']) {
      const statusId = statuses.find((status) => status.type === type)?.id;
      const created = await gql(create, {
        ...scope,
        variables: { input: { title: type, statusId, cycleId } },
      });
      expectNoGraphQLErrors(created);
      ids.set(type, created.body.data.createIssue.id);
    }
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { archiveIssue(id: $id) { id } }', {
        ...scope,
        variables: { id: ids.get('UNSTARTED') },
      }),
    );
    await ctx.migrationOrm.em.execute(
      'update cycle set start_date = start_date - 35, end_date = end_date - 35 where workspace_id = ?',
      [workspace.id],
    );

    await runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);
    await runRetentionSchedules(['CycleScheduler.rollOverDueCycles']);

    const cycles = await gql(list, scope);
    expectNoGraphQLErrors(cycles);
    expect(cycles.body.data.cycles.edges).toHaveLength(9);
    expect(cycles.body.data.cycles.edges[4].node.closedAt).toBeTruthy();
    expect(cycles.body.data.cycles.edges[5].node).toMatchObject({
      startDate,
      number: 6,
      closedAt: null,
    });
    for (const [type, id] of ids) {
      const current = await gql(
        `query ($id: ID!) {
        issue(id: $id) {
          cycle { number }
          history(first: 10) { edges { node { changedFields cycleId actor { id } } } }
        }
      }`,
        { ...scope, variables: { id } },
      );
      expectNoGraphQLErrors(current);
      const issue = current.body.data.issue;
      expect(issue.cycle.number).toBe(type === 'STARTED' ? 6 : 1);
      if (type === 'STARTED') {
        expect(issue.history.edges).toHaveLength(2);
        expect(issue.history.edges[0].node).toEqual({
          cycleId: cycles.body.data.cycles.edges[5].node.id,
          changedFields: ['cycle'],
          actor: null,
        });
        expect(issue.history.edges[1].node.cycleId).toBe(cycleId);
        const expired = await gql(update, {
          ...scope,
          variables: { id, input: { cycleId } },
        });
        expect(expired.body.errors[0].extensions.code).toBe('BAD_REQUEST');
      }
    }
  });
});
