import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Issue history (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    addWorkspaceMember,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('records the actor and creation time of each snapshot', async () => {
    const owner = await createAuthenticatedUser('History owner');
    const editor = await createAuthenticatedUser('History editor');
    const workspace = await createWorkspace(owner, 'Issue history');
    const member = await addWorkspaceMember(owner, workspace.id, editor.email);
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const identity = await ctx.gql(
      'query { currentWorkspaceMember { id } }',
      scope,
    );
    expectNoGraphQLErrors(identity);
    const [status] = await workspaceIssueStatuses(scope);
    const created = await ctx.gql(
      'mutation ($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: { title: 'First title', statusId: status.id, priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(created);
    const id = created.body.data.issueCreate.id as string;
    const readHistory = () =>
      ctx.migrationOrm.em.execute(
        `select title, actor_id, created_at
         from issue_history where workspace_id = ? and source_id = ?
         order by created_at desc, id desc`,
        [workspace.id, id],
      );
    const initial = await readHistory();
    expect(initial).toEqual([
      {
        title: 'First title',
        actor_id: identity.body.data.currentWorkspaceMember.id,
        created_at: expect.anything(),
      },
    ]);

    const changeTitle =
      'mutation ($id: ID!) { issueUpdate(id: $id, input: { title: "Second title" }) { id } }';
    const updated = await ctx.gql(changeTitle, {
      ...scope,
      cookies: editor.cookies,
      variables: { id },
    });
    expectNoGraphQLErrors(updated);
    const revisions = await readHistory();
    expect(revisions).toEqual([
      {
        title: 'Second title',
        actor_id: member.id,
        created_at: expect.anything(),
      },
      initial[0],
    ]);

    const repeated = await ctx.gql(changeTitle, {
      ...scope,
      variables: { id },
    });
    expectNoGraphQLErrors(repeated);
    expect(await readHistory()).toEqual(revisions);

    const history = `query History($id: ID!, $after: String) {
      issue(id: $id) {
        history(first: 1, after: $after) {
          edges {
            cursor
            node {
              id createdAt actor { id } issue { id }
              title priority statusId projectId parentId changedFields
            }
          }
          pageInfo { hasNextPage }
        }
      }
    }`;
    const latest = await ctx.gql(history, { ...scope, variables: { id } });
    expectNoGraphQLErrors(latest);
    const page = latest.body.data.issue.history;
    expect(page.pageInfo.hasNextPage).toBe(true);
    expect(page.edges).toHaveLength(1);
    expect(page.edges[0].node).toEqual({
      id: expect.any(String),
      createdAt: expect.any(String),
      actor: { id: member.id },
      issue: { id },
      title: 'Second title',
      priority: 0,
      statusId: status.id,
      projectId: null,
      parentId: null,
      changedFields: ['title'],
    });
    const previous = await ctx.gql(history, {
      ...scope,
      variables: { id, after: page.edges[0].cursor },
    });
    expectNoGraphQLErrors(previous);
    expect(previous.body.data.issue.history.pageInfo.hasNextPage).toBe(false);
    expect(previous.body.data.issue.history.edges[0].node).toMatchObject({
      title: 'First title',
      actor: { id: identity.body.data.currentWorkspaceMember.id },
    });

    const foreign = await createWorkspace(owner, 'Foreign history');
    const outside = await ctx.gql(history, {
      cookies: owner.cookies,
      workspaceId: foreign.id,
      variables: { id },
    });
    expect(outside.body.errors?.[0].extensions.code).toBe('NOT_FOUND');

    const readerKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'History reader without member access',
      permissions: ['ISSUE__READ', 'ISSUE_HISTORY__READ'],
    });
    const readOnly = await ctx.gql(history, {
      workspaceId: workspace.id,
      bearerToken: readerKey.apiKey,
      variables: { id },
    });
    expectNoGraphQLErrors(readOnly);
    expect(readOnly.body.data.issue.history.edges[0].node).toMatchObject({
      title: 'Second title',
      actor: null,
    });

    const issueKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Issue management without history',
      permissions: ['ISSUE__MANAGE'],
    });
    const restricted = {
      workspaceId: workspace.id,
      bearerToken: issueKey.apiKey,
      variables: { id },
    };
    expectNoGraphQLErrors(
      await ctx.gql('query ($id: ID!) { issue(id: $id) { id } }', restricted),
    );
    const denied = await ctx.gql(history, restricted);
    expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    expect(denied.body.errors?.[0].path).toEqual(['issue', 'history']);

    const trash = await ctx.gql(
      'mutation ($id: ID!) { issueDelete(id: $id) }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(trash);
    const trashed = await ctx.gql(history, { ...scope, variables: { id } });
    expectNoGraphQLErrors(trashed);
    expect(
      trashed.body.data.issue.history.edges[0].node.changedFields,
    ).toContain('trashedAt');
    expect(await readHistory()).toHaveLength(3);
    const purge = await ctx.gql(
      'mutation ($id: ID!) { issueDelete(id: $id, permanentlyDelete: true) }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(purge);
    expect(await readHistory()).toEqual([]);
  });

  it.each(['issue_history', 'project_history'])(
    'allows request roles to append to %s but not modify or remove snapshots directly',
    async (table) => {
      for (const role of ['anonymous', 'authenticated']) {
        const privileges = await ctx.migrationOrm.em.execute(
          `select has_table_privilege(?, ?, 'INSERT') as can_insert,
                  has_table_privilege(?, ?, 'UPDATE') as can_update,
                  has_table_privilege(?, ?, 'DELETE') as can_delete,
                  has_table_privilege(?, ?, 'TRUNCATE') as can_truncate`,
          [role, table, role, table, role, table, role, table],
        );
        expect(privileges).toEqual([
          {
            can_insert: true,
            can_update: false,
            can_delete: false,
            can_truncate: false,
          },
        ]);
      }
    },
  );
});
