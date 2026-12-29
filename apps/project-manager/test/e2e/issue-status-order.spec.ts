import assert from 'node:assert/strict';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Issue status order (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    createWorkspaceApiKey,
    workspaceIssueStatuses,
    addWorkspaceMember,
  } = createWorkspaceAuthHelpers(ctx);

  it('keeps the member default independent of triage, ordering and other workspaces', async () => {
    const user = await createAuthenticatedUser('Status owner');
    const home = await createWorkspace(user, 'Defaults');
    const other = await createWorkspace(user, 'Outside');
    const scope = { workspaceId: home.id, cookies: user.cookies };
    const run = async (query: string) => {
      const result = await gql(query, scope);
      expectNoGraphQLErrors(result);
      return result.body.data;
    };
    const read = '{selectedWorkspace{settings{defaultIssueStatus{id}}}}';
    const save = (id: string | null) =>
      `mutation {workspaceSettingsUpdate(input:{defaultIssueStatusId:${JSON.stringify(id)}}){settings{defaultIssueStatus{id}}}}`;
    const archive = (id: string) =>
      `mutation {issueStatusArchive(id:"${id}"){id}}`;
    const [backlog, todo, started] = await workspaceIssueStatuses(scope);
    const [outside] = await workspaceIssueStatuses({
      ...scope,
      workspaceId: other.id,
    });
    expect(
      (await run(read)).selectedWorkspace.settings.defaultIssueStatus.id,
    ).toBe(backlog.id);
    const {
      issueStatusCreate: { id },
    }: { issueStatusCreate: { id: string } } = await run(
      'mutation {issueStatusCreate(input:{type:UNSTARTED,name:"Next"}){id} workspaceSettingsUpdate(input:{triageEnabled:true}){settings{triageEnabled}}}',
    );
    const [triage] = await workspaceIssueStatuses(scope);
    expect(triage.type).toBe('TRIAGE');
    for (const invalid of [triage, started, outside]) {
      expect(
        (await gql(save(invalid.id), scope)).body.errors[0].extensions.code,
      ).toBe('BAD_REQUEST');
    }
    const key = await createWorkspaceApiKey(user, home.id, {
      name: 'Cycle editor',
      permissions: ['CYCLE__WRITE'],
    });
    const denied = await gql(save(id), {
      workspaceId: home.id,
      bearerToken: key.apiKey,
    });
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      (await run(save(id))).workspaceSettingsUpdate.settings.defaultIssueStatus
        .id,
    ).toBe(id);
    expect((await gql(archive(id), scope)).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );
    await run(
      `mutation {issueStatusMove(id:"${id}",input:{beforeId:"${todo.id}"}){id}}`,
    );
    expect(
      (await run(read)).selectedWorkspace.settings.defaultIssueStatus.id,
    ).toBe(id);
    const create =
      'mutation {issueCreate(input:{title:"Member task"}){status{id}}}';
    expect((await run(create)).issueCreate.status.id).toBe(id);
    await run(save(backlog.id));
    expect((await run(create)).issueCreate.status.id).toBe(backlog.id);
    await run(archive(todo.id));
    expect(
      (await gql(save(todo.id), scope)).body.errors[0].extensions.code,
    ).toBe('BAD_REQUEST');
    await run(save(id));
    await run(save(null));
    expect(
      (await run(read)).selectedWorkspace.settings.defaultIssueStatus.id,
    ).toBe(backlog.id);
  });

  it('searches status names before pagination within the selected workspace', async () => {
    const owner = await createAuthenticatedUser('Status search owner');
    const home = await createWorkspace(owner, 'Status search');
    const other = await createWorkspace(owner, 'Other statuses');
    const scope = { workspaceId: home.id, cookies: owner.cookies };
    for (const [workspaceId, name] of [
      [home.id, 'Release Review'],
      [home.id, 'Design Review'],
      [other.id, 'Foreign Review'],
    ]) {
      const created = await gql(
        'mutation ($input: IssueStatusCreateInput!) { issueStatusCreate(input: $input) { id } }',
        {
          ...scope,
          workspaceId,
          variables: { input: { type: 'STARTED', name, color: '#2563eb' } },
        },
      );
      expectNoGraphQLErrors(created);
    }
    const search = async (query: string, after?: string) => {
      const response = await gql(
        'query ($query: String!, $after: String) { selectedWorkspace { issueStatuses(first: 1, query: $query, after: $after) { edges { node { name } } pageInfo { hasNextPage endCursor } } } }',
        { ...scope, variables: { query, after } },
      );
      expectNoGraphQLErrors(response);
      return response.body.data.selectedWorkspace.issueStatuses;
    };
    const first = await search('review');
    expect(first.pageInfo.hasNextPage).toBe(true);
    const next = await search('review', first.pageInfo.endCursor);
    expect(next.pageInfo.hasNextPage).toBe(false);
    expect([first.edges[0].node.name, next.edges[0].node.name].sort()).toEqual([
      'Design Review',
      'Release Review',
    ]);
    expect((await search('progress')).edges).toEqual([
      { node: { name: 'In progress' } },
    ]);
  });

  it('restricts status changes by workspace and maintains order across cursor pages', async () => {
    const owner = await createAuthenticatedUser('Workflow owner');
    const peer = await createAuthenticatedUser('Workflow member');
    const home = await createWorkspace(owner, 'Workflow home');
    const foreign = await createWorkspace(owner, 'Workflow outside');
    await addWorkspaceMember(owner, home.id, peer.email);
    const scope = { workspaceId: home.id, cookies: owner.cookies };
    const outside = { workspaceId: foreign.id, cookies: owner.cookies };
    const statuses = await workspaceIssueStatuses(scope);
    const todo = statuses.find((status) => status.type === 'UNSTARTED');
    assert.ok(todo, 'Expected the default Todo issue status');
    const createState =
      'mutation ($input: IssueStatusCreateInput!) { issueStatusCreate(input: $input) { id name type color description createdAt updatedAt archivedAt } }';
    const input = {
      type: 'UNSTARTED',
      name: 'Ready for review',
      color: '#2563eb',
      description: 'Ready for a first review.',
    };
    const refused = await gql(createState, {
      workspaceId: home.id,
      cookies: peer.cookies,
      variables: { input },
    });
    expect(refused.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    const created = await gql(createState, { ...scope, variables: { input } });
    expectNoGraphQLErrors(created);
    const statusId = created.body.data.issueStatusCreate.id as string;
    expect(created.body.data.issueStatusCreate).toMatchObject({
      color: input.color,
      description: input.description,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      archivedAt: null,
    });
    const updateState =
      'mutation ($id: ID!, $input: IssueStatusUpdateInput!) { issueStatusUpdate(id: $id, input: $input) { id name color description createdAt updatedAt } }';
    const rename = {
      id: statusId,
      input: { name: 'Ready', description: null },
    };
    expect(
      (await gql(updateState, { ...outside, variables: rename })).body
        .errors?.[0].extensions.code,
    ).toBe('NOT_FOUND');
    const renamed = await gql(updateState, { ...scope, variables: rename });
    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.issueStatusUpdate).toMatchObject({
      color: input.color,
      description: null,
      createdAt: created.body.data.issueStatusCreate.createdAt,
    });
    expect(
      Date.parse(renamed.body.data.issueStatusUpdate.updatedAt),
    ).toBeGreaterThan(
      Date.parse(created.body.data.issueStatusCreate.updatedAt),
    );
    const move =
      'mutation ($id: ID!, $input: IssueStatusMoveInput!) { issueStatusMove(id: $id, input: $input) { id position } }';
    const moved = await gql(move, {
      ...scope,
      variables: { id: statusId, input: { beforeId: todo.id } },
    });
    expectNoGraphQLErrors(moved);
    expect(moved.body.data.issueStatusMove).toEqual({
      id: statusId,
      position: expect.any(String),
    });
    const otherType = statuses.find(({ type }) => type === 'BACKLOG');
    const invalidMove = await gql(move, {
      ...scope,
      variables: { id: statusId, input: { beforeId: otherType?.id } },
    });
    expect(invalidMove.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    expect(
      (await workspaceIssueStatuses(scope))
        .filter(({ type }) => type === 'UNSTARTED')
        .map(({ name }) => name),
    ).toEqual(['Ready', 'Todo']);
    const repeatedMove = await gql(move, {
      ...scope,
      variables: { id: statusId, input: { beforeId: todo.id } },
    });
    expectNoGraphQLErrors(repeatedMove);
    expect(repeatedMove.body.data.issueStatusMove).toEqual(
      moved.body.data.issueStatusMove,
    );
    const movedAfter = await gql(move, {
      ...scope,
      variables: { id: statusId, input: { afterId: todo.id } },
    });
    expectNoGraphQLErrors(movedAfter);
    expect(
      (await workspaceIssueStatuses(scope))
        .filter(({ type }) => type === 'UNSTARTED')
        .map(({ name }) => name),
    ).toEqual(['Todo', 'Ready']);

    // Adjacent Base 94 digits require an extra character between them.
    await ctx.migrationOrm.em.execute(
      'update issue_status set position = ? where workspace_id = ? and id = ?',
      ['!"', home.id, otherType?.id],
    );
    await ctx.migrationOrm.em.execute(
      'update issue_status set position = ? where workspace_id = ? and id = ?',
      ['!#', home.id, statusId],
    );
    const positionsQuery =
      'select id::text, position from issue_status where workspace_id = ? order by id';
    const beforeMove = await ctx.migrationOrm.em.execute<
      { id: string; position: string }[]
    >(positionsQuery, [home.id]);
    const movedBetween = await gql(move, {
      ...scope,
      variables: { id: todo.id, input: { beforeId: statusId } },
    });
    expectNoGraphQLErrors(movedBetween);
    expect(movedBetween.body.data.issueStatusMove).toEqual({
      id: todo.id,
      position: '!"P',
    });
    expect(
      await ctx.migrationOrm.em.execute(positionsQuery, [home.id]),
    ).toEqual(
      beforeMove.map((item) =>
        item.id === todo.id ? { ...item, position: '!"P' } : item,
      ),
    );
    expect(
      (await workspaceIssueStatuses(scope)).map(({ name }) => name),
    ).toEqual([
      'Backlog',
      'Todo',
      'Ready',
      'In progress',
      'Done',
      'Canceled',
      'Duplicate',
    ]);
    const firstPage = await gql(
      'query { selectedWorkspace { issueStatuses(first: 2, orderBy: { field: POSITION, direction: ASC }) { edges { node { name position } } pageInfo { endCursor } } } }',
      scope,
    );
    expectNoGraphQLErrors(firstPage);
    const page = firstPage.body.data.selectedWorkspace.issueStatuses;
    expect(page.edges).toEqual([
      { node: { name: 'Backlog', position: '!"' } },
      { node: { name: 'Todo', position: '!"P' } },
    ]);
    const nextPage = await gql(
      'query ($after: String!) { selectedWorkspace { issueStatuses(first: 2, after: $after, orderBy: { field: POSITION, direction: ASC }) { edges { node { name } } } } }',
      { ...scope, variables: { after: page.pageInfo.endCursor } },
    );
    expectNoGraphQLErrors(nextPage);
    expect(
      nextPage.body.data.selectedWorkspace.issueStatuses.edges.map(
        ({ node }: { node: { name: string } }) => node.name,
      ),
    ).toEqual(['Ready', 'In progress']);

    const triage = { type: 'TRIAGE', name: 'Triage' };
    const response = await gql(createState, {
      ...scope,
      variables: { input: triage },
    });
    expectNoGraphQLErrors(response);
    expect(response.body.data.issueStatusCreate).toMatchObject(triage);
    const duplicate = await gql(createState, {
      ...scope,
      variables: { input: { type: 'DUPLICATE', name: 'Already reported' } },
    });
    expect(duplicate.body.errors?.[0].extensions.code).toBe('CONFLICT');
    const orderedTypes = (await workspaceIssueStatuses(scope)).map(
      ({ type }) => type,
    );
    expect(orderedTypes.at(0)).toBe('TRIAGE');
    expect(orderedTypes.at(-1)).toBe('DUPLICATE');
  });
});
