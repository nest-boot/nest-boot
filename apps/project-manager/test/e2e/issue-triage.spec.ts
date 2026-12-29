import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace issue triage (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    createWorkspaceApiKey,
    workspaceIssueStatuses,
  } = createWorkspaceAuthHelpers(ctx);

  const enable =
    'mutation { workspaceSettingsUpdate(input: {triageEnabled: true}) { settings { triageEnabled } } }';
  const submit =
    'mutation { issueCreate(input: {title: "Inbound report"}) { id number } }';
  const sendToTriage = async (
    scope: Parameters<typeof workspaceIssueStatuses>[0],
  ) => {
    const [triage] = await workspaceIssueStatuses(scope);
    expect(triage.type).toBe('TRIAGE');
    return await gql(
      'mutation ($id: ID!) { issueCreate(input: {title: "Inbound report",statusId:$id}) { id number } }',
      { ...scope, variables: { id: triage.id } },
    );
  };
  const decide = `mutation ($id: ID!, $input: IssueTriageInput!) {
    issueTriage(id: $id, input: $input) {
      id status { type } triageSnoozedUntil canceledAt
    }
  }`;
  const queues = `query {
    ready: issues(first: 10, triage: READY, includeArchived: true, includeTrashed: true) { edges { node { id } } }
    readyCount: issuesCount(triage: READY) { count }
    snoozed: issues(first: 10, triage: SNOOZED) { edges { node { id } } }
    snoozedCount: issuesCount(triage: SNOOZED) { count }
  }`;

  it('keeps intake independent of status creation and preserves queued work while disabled', async () => {
    const owner = await createAuthenticatedUser('Triage settings');
    const workspace = await createWorkspace(owner, 'Optional intake');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const run = async (query: string) => {
      const result = await gql(query, scope);
      expectNoGraphQLErrors(result);
      return result.body.data;
    };
    const set = (input: string) =>
      run(
        `mutation {workspaceSettingsUpdate(input:{${input}}){settings{triageEnabled triageRequirePriority}}}`,
      );
    const flags = await run(
      '{ currentWorkspace { settings { triageEnabled triageRequirePriority } } }',
    );
    expect(flags.currentWorkspace.settings).toEqual({
      triageEnabled: false,
      triageRequirePriority: false,
    });
    const { issueStatusCreate: status }: { issueStatusCreate: { id: string } } =
      await run(
        'mutation {issueStatusCreate(input:{type:TRIAGE,name:"Incoming"}){id}}',
      );
    const create =
      'mutation {issueCreate(input:{title:"Review"}){id status{id type}}}';
    expect((await run(create)).issueCreate.status.type).toBe('BACKLOG');
    await set('triageEnabled:true,triageRequirePriority:true');
    expect((await run(create)).issueCreate.status.type).toBe('BACKLOG');
    const {
      issueCreate: report,
    }: { issueCreate: { id: string; status: { id: string } } } = await run(
      `mutation {issueCreate(input:{title:"Review",statusId:"${status.id}"}){id status{id type}}}`,
    );
    expect(report.status.id).toBe(status.id);
    const accept = (priority = '') =>
      gql(
        `mutation {issueTriage(id:"${report.id}", input:{action:ACCEPT ${priority}}){priority status{type}}}`,
        scope,
      );
    expect((await accept()).body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const [, backlog] = await workspaceIssueStatuses(scope);
    expect(backlog.type).toBe('BACKLOG');
    expect(
      (
        await gql(
          `mutation {issueUpdate(id:"${report.id}",input:{statusId:"${backlog.id}"}){id}}`,
          scope,
        )
      ).body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
    await set('triageEnabled:false');
    expect((await run(queues)).readyCount.count).toBe(0);
    expect((await run(create)).issueCreate.status.type).toBe('BACKLOG');
    expect(
      (
        await gql(
          `mutation {issueCreate(input:{title:"Blocked",statusId:"${status.id}"}){id}}`,
          scope,
        )
      ).body.errors[0].extensions.code,
    ).toBe('CONFLICT');
    expect((await accept()).body.errors[0].extensions.code).toBe('CONFLICT');
    const enabled = await set('triageEnabled:true');
    expect(enabled.workspaceSettingsUpdate.settings.triageRequirePriority).toBe(
      true,
    );
    expect((await run(queues)).ready.edges).toEqual([
      { node: { id: report.id } },
    ]);
    expect(
      (await workspaceIssueStatuses(scope)).filter(
        ({ type }) => type === 'TRIAGE',
      ),
    ).toHaveLength(1);
    const result = await accept('priority:0');
    expectNoGraphQLErrors(result);
    expect(result.body.data.issueTriage).toEqual({
      priority: 0,
      status: { type: 'BACKLOG' },
    });
  });

  it('routes submissions to backlog before triage setup and enforces workspace, permission and decision boundaries', async () => {
    const owner = await createAuthenticatedUser('Intake owner');
    const workspace = await createWorkspace(owner, 'Triage intake');
    const other = await createWorkspace(owner, 'Other intake');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const outside = { workspaceId: other.id, cookies: owner.cookies };
    const initial = await gql(
      'mutation { issueCreate(input: {title: "Default"}) { status { type } } }',
      scope,
    );
    expectNoGraphQLErrors(initial);
    expect(initial.body.data.issueCreate.status.type).toBe('BACKLOG');
    const [backlog] = await workspaceIssueStatuses(scope);
    expectNoGraphQLErrors(await gql(enable, scope));
    const explicit = await gql(
      'mutation ($id: ID!) { issueCreate(input: {title: "Explicit", statusId: $id}) { id status { type } } }',
      {
        ...scope,
        variables: { id: backlog.id },
      },
    );
    expectNoGraphQLErrors(explicit);
    expect(explicit.body.data.issueCreate.status.type).toBe('BACKLOG');
    const writer = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Intake integration',
      permissions: ['ISSUE__WRITE'],
      memberId: null,
    });
    const inbound = await gql(submit, {
      workspaceId: workspace.id,
      bearerToken: writer.apiKey,
    });
    expectNoGraphQLErrors(inbound);
    const id = inbound.body.data.issueCreate.id as string;
    expect(inbound.body.data.issueCreate.number).toBe(3);
    const inbox = await gql(queues, scope);
    expectNoGraphQLErrors(inbox);
    expect(inbox.body.data.ready.edges).toEqual([{ node: { id } }]);
    expect((await gql(queues, outside)).body.data.readyCount.count).toBe(0);

    const variables = { id, input: { action: 'ACCEPT' } };
    const reader = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Reader',
      permissions: ['ISSUE__READ'],
    });
    const forbidden = await gql(decide, {
      workspaceId: workspace.id,
      bearerToken: reader.apiKey,
      variables,
    });
    expect(forbidden.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    const missing = await gql(decide, { ...outside, variables });
    expect(missing.body.errors?.[0].extensions.code).toBe('NOT_FOUND');

    const accepted = await gql(decide, { ...scope, variables });
    expectNoGraphQLErrors(accepted);
    expect(accepted.body.data.issueTriage).toMatchObject({
      status: { type: 'BACKLOG' },
      canceledAt: null,
    });
    const stale = await gql(decide, {
      ...scope,
      variables: { id, input: { action: 'DECLINE' } },
    });
    expect(stale.body.errors?.[0].extensions.code).toBe('CONFLICT');
    const staleDuplicate = await gql(decide, {
      ...scope,
      variables: {
        id,
        input: {
          action: 'DUPLICATE',
          relatedIssueId: explicit.body.data.issueCreate.id,
        },
      },
    });
    expect(staleDuplicate.body.errors?.[0].extensions.code).toBe('CONFLICT');
    expect((await gql(queues, scope)).body.data.readyCount.count).toBe(0);
  });

  it('keeps snoozes shared and historical, wakes on expiry, edit or comment, and records a decline', async () => {
    const owner = await createAuthenticatedUser('Review owner');
    const workspace = await createWorkspace(owner, 'Review later');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    expectNoGraphQLErrors(await gql(enable, scope));
    const created = await sendToTriage(scope);
    expectNoGraphQLErrors(created);
    const id = created.body.data.issueCreate.id as string;
    const review = (input: Record<string, unknown>) =>
      gql(decide, { ...scope, variables: { id, input } });
    const until = new Date(Date.now() + 86_400_000).toISOString();
    for (const input of [
      { action: 'SNOOZE' },
      { action: 'SNOOZE', until: '2000-01-01T00:00:00Z' },
      { action: 'ACCEPT', until },
      { action: 'DUPLICATE' },
    ]) {
      expect((await review(input)).body.errors?.[0].extensions.code).toBe(
        'BAD_REQUEST',
      );
    }

    const snooze = { action: 'SNOOZE', until };
    const snoozed = await review(snooze);
    expectNoGraphQLErrors(snoozed);
    expect(snoozed.body.data.issueTriage).toMatchObject({
      status: { type: 'TRIAGE' },
      triageSnoozedUntil: until,
    });
    const hidden = await gql(queues, scope);
    expectNoGraphQLErrors(hidden);
    expect(hidden.body.data).toEqual({
      ready: { edges: [] },
      readyCount: { count: 0 },
      snoozed: { edges: [{ node: { id } }] },
      snoozedCount: { count: 1 },
    });
    const history = await gql(
      'query ($id: ID!) { issue(id: $id) { history(first: 1) { edges { node { changedFields triageSnoozedUntil } } } } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(history);
    expect(history.body.data.issue.history.edges[0].node).toEqual({
      changedFields: ['triageSnoozedUntil'],
      triageSnoozedUntil: until,
    });
    const edited = await gql(
      'mutation ($id: ID!) { issueUpdate(id: $id, input: {title: "Edited"}) { triageSnoozedUntil } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(edited);
    expect(edited.body.data.issueUpdate.triageSnoozedUntil).toBeNull();
    expect((await gql(queues, scope)).body.data.ready.edges).toEqual([
      { node: { id } },
    ]);
    expectNoGraphQLErrors(await review(snooze));
    // Move the deadline into the past without changing the server clock.
    await ctx.migrationOrm.em.execute(
      "update issue set triage_snoozed_until = now() - interval '1 second' where id = ?",
      [id],
    );
    const expired = await gql(queues, scope);
    expect(expired.body.data.ready.edges).toEqual([{ node: { id } }]);
    expect(expired.body.data.snoozedCount.count).toBe(0);
    expectNoGraphQLErrors(await review(snooze));
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { issueCommentCreate(input: {issueId: $id, body: "More detail"}) { id } }',
        { ...scope, variables: { id } },
      ),
    );
    expect((await gql(queues, scope)).body.data.readyCount.count).toBe(1);
    expectNoGraphQLErrors(await review(snooze));
    const declined = await review({ action: 'DECLINE' });
    expectNoGraphQLErrors(declined);
    expect(declined.body.data.issueTriage).toMatchObject({
      status: { type: 'CANCELED' },
      canceledAt: expect.any(String),
      triageSnoozedUntil: null,
    });
  });

  it('serializes conflicting decisions and clears snoozes when a manual status edit leaves triage', async () => {
    const owner = await createAuthenticatedUser('Concurrent reviewer');
    const workspace = await createWorkspace(owner, 'Concurrent reviews');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const [backlog] = await workspaceIssueStatuses(scope);
    const enabled = await gql(enable, scope);
    expectNoGraphQLErrors(enabled);
    const created = await sendToTriage(scope);
    expectNoGraphQLErrors(created);
    const id = created.body.data.issueCreate.id as string;
    const until = new Date(Date.now() + 86_400_000).toISOString();
    expectNoGraphQLErrors(
      await gql(decide, {
        ...scope,
        variables: { id, input: { action: 'SNOOZE', until } },
      }),
    );
    const [triage] = await workspaceIssueStatuses(scope);
    expect(triage.type).toBe('TRIAGE');
    for (const statusId of [backlog.id, triage.id]) {
      const updated = await gql(
        'mutation ($id: ID!, $statusId: ID!) { issueUpdate(id: $id, input: {statusId: $statusId}) { triageSnoozedUntil } }',
        { ...scope, variables: { id, statusId } },
      );
      expectNoGraphQLErrors(updated);
      expect(updated.body.data.issueUpdate.triageSnoozedUntil).toBeNull();
    }
    const results = await Promise.all(
      ['ACCEPT', 'DECLINE'].map((action) =>
        gql(decide, { ...scope, variables: { id, input: { action } } }),
      ),
    );
    expect(
      results.filter((result) => result.body.data?.issueTriage),
    ).toHaveLength(1);
    expect(
      results.filter(
        (result) => result.body.errors?.[0].extensions.code === 'CONFLICT',
      ),
    ).toHaveLength(1);
  });

  it('marks and unlinks duplicates and excludes archived issues from triage', async () => {
    const owner = await createAuthenticatedUser('Duplicate owner');
    const workspace = await createWorkspace(owner, 'Duplicate review');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    expectNoGraphQLErrors(await gql(enable, scope));
    const source = await sendToTriage(scope);
    const target = await gql(submit, scope);
    const id = source.body.data.issueCreate.id as string;
    const relatedIssueId = target.body.data.issueCreate.id as string;
    const markDuplicate = () =>
      gql(decide, {
        ...scope,
        variables: { id, input: { action: 'DUPLICATE', relatedIssueId } },
      });
    const marked = await markDuplicate();
    expectNoGraphQLErrors(marked);
    expect(marked.body.data.issueTriage.status.type).toBe('DUPLICATE');
    const linked = await gql(
      'query ($id: ID!) { issue(id: $id) { relations(first: 1) { edges { node { id type relatedIssue { id } } } } } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(linked);
    const relation: { id: string } =
      linked.body.data.issue.relations.edges[0].node;
    expect(relation).toMatchObject({
      type: 'DUPLICATE',
      relatedIssue: { id: relatedIssueId },
    });
    expectNoGraphQLErrors(
      await gql(`mutation{issueRelationDelete(id:"${relation.id}")}`, scope),
    );
    const undone = await gql(
      `{issue(id:"${id}"){status{type} canceledAt}}`,
      scope,
    );
    expect(undone.body.data.issue).toEqual({
      status: { type: 'BACKLOG' },
      canceledAt: null,
    });
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { issueArchive(id: $id) { id } }', {
        ...scope,
        variables: { id: relatedIssueId },
      }),
    );
    expect((await gql(queues, scope)).body.data.ready.edges).toEqual([]);
    const archived = await gql(decide, {
      ...scope,
      variables: { id: relatedIssueId, input: { action: 'ACCEPT' } },
    });
    expect(archived.body.errors?.[0].extensions.code).toBe('CONFLICT');
  });
});
