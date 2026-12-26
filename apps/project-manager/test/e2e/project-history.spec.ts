import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Project history (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  const history = `query ($id: ID!, $after: String) {
    project(id: $id) {
      history(first: 1, after: $after) {
        edges {
          cursor
          node {
            id createdAt actor { id } createdBy { id } project { id name }
            changedFields name description startDate targetDate priority statusId
            archivedAt trashedAt
          }
        }
        pageInfo { hasNextPage }
      }
    }
  }`;

  it('pages project snapshots independently of issue history and project management grants', async () => {
    const owner = await createAuthenticatedUser('Project owner');
    const editor = await createAuthenticatedUser('Project editor');
    const workspace = await createWorkspace(owner, 'Project history');
    const member = await addWorkspaceMember(owner, workspace.id, editor.email);
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await ctx.gql(
      `mutation {
        projectCreate(input: {
          name: "First" description: "Original" startDate: "2026-01-03"
          targetDate: "2026-04-30" priority: 0
        }) { id status { id } createdBy { id } }
      }`,
      scope,
    );
    expectNoGraphQLErrors(created);
    const project = created.body.data.projectCreate;
    const id = project.id as string;
    const options = { ...scope, cookies: editor.cookies, variables: { id } };
    const rename =
      'mutation ($id: ID!) { projectUpdate(id: $id, input: { name: "Second" }) { id } }';
    expectNoGraphQLErrors(await ctx.gql(rename, options));
    // Updating only the audit fields should not produce another snapshot.
    expectNoGraphQLErrors(
      await ctx.gql(rename, { ...scope, variables: { id } }),
    );
    const latest = await ctx.gql(history, options);
    expectNoGraphQLErrors(latest);
    const page = latest.body.data.project.history;
    expect(page.pageInfo.hasNextPage).toBe(true);
    expect(page.edges).toHaveLength(1);
    expect(page.edges[0].node).toMatchObject({
      id: expect.any(String),
      createdAt: expect.any(String),
      actor: { id: member.id },
      createdBy: project.createdBy,
      changedFields: ['name'],
      name: 'Second',
      description: 'Original',
      startDate: '2026-01-03',
      targetDate: '2026-04-30',
      priority: 0,
      statusId: project.status.id,
    });
    const previous = await ctx.gql(history, {
      ...options,
      variables: { id, after: page.edges[0].cursor },
    });
    expectNoGraphQLErrors(previous);
    expect(previous.body.data.project.history.pageInfo.hasNextPage).toBe(false);
    expect(previous.body.data.project.history.edges[0].node).toMatchObject({
      name: 'First',
      actor: project.createdBy,
      project: { id, name: 'Second' },
    });

    const other = await createWorkspace(owner, 'Other workspace');
    const outside = await ctx.gql(history, {
      ...scope,
      workspaceId: other.id,
      variables: { id },
    });
    expectNoGraphQLErrors(outside);
    expect(outside.body.data.project).toBeNull();

    const manager = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Project manager without project history',
      permissions: ['PROJECT__MANAGE', 'ISSUE_HISTORY__READ'],
    });
    const denied = await ctx.gql(history, {
      workspaceId: workspace.id,
      bearerToken: manager.apiKey,
      variables: { id },
    });
    expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    expect(denied.body.errors?.[0].path).toEqual(['project', 'history']);

    const reader = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Project history reader',
      permissions: ['PROJECT__READ', 'PROJECT_HISTORY__READ'],
    });
    const allowed = await ctx.gql(history, {
      workspaceId: workspace.id,
      bearerToken: reader.apiKey,
      variables: { id },
    });
    expectNoGraphQLErrors(allowed);
    expect(allowed.body.data.project.history.edges[0].node).toMatchObject({
      name: 'Second',
      actor: null,
    });
  });

  it('retains snapshots through archive, trash and restore until permanent cleanup', async () => {
    const owner = await createAuthenticatedUser('Project retention owner');
    const workspace = await createWorkspace(owner, 'Project retention');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await ctx.gql(
      'mutation { projectCreate(input: { name: "Retained" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(created);
    const id = created.body.data.projectCreate.id as string;
    const options = { ...scope, variables: { id } };
    const trash = 'mutation ($id: ID!) { projectDelete(id: $id) }';
    const readLatest = async () => {
      const result = await ctx.gql(history, options);
      expectNoGraphQLErrors(result);
      return result.body.data.project.history.edges[0].node;
    };
    expectNoGraphQLErrors(
      await ctx.gql(
        'mutation ($id: ID!) { projectArchive(id: $id) { id } }',
        options,
      ),
    );
    expect((await readLatest()).archivedAt).toEqual(expect.any(String));
    expectNoGraphQLErrors(await ctx.gql(trash, options));
    expect((await readLatest()).changedFields).toContain('trashedAt');
    expectNoGraphQLErrors(
      await ctx.gql(
        'mutation ($id: ID!) { projectUnarchive(id: $id) { id } }',
        options,
      ),
    );
    expect(await readLatest()).toMatchObject({
      archivedAt: null,
      trashedAt: null,
    });
    expectNoGraphQLErrors(await ctx.gql(trash, options));
    const snapshots = () =>
      ctx.migrationOrm.em.execute(
        'select id from project_history where workspace_id = ? and source_id = ?',
        [workspace.id, id],
      );
    expect(await snapshots()).toHaveLength(5);
    await ctx.migrationOrm.em.execute(
      "update project set trashed_at = now() - interval '31 days' where id = ?",
      [id],
    );
    await ctx.runRetentionSchedules([
      'ProjectRetentionScheduler.purgeDeletedProjects',
    ]);
    expect(await snapshots()).toHaveLength(0);
  });
});
