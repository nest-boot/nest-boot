import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace resource permissions (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('grants daily work through membership and limits API keys to selected resources', async () => {
    const owner = await createAuthenticatedUser('Workspace owner');
    const editor = await createAuthenticatedUser('Workspace editor');
    const workspace = await createWorkspace(owner, 'Resource permissions');
    await addWorkspaceMember(owner, workspace.id, editor.email);
    const scope = { workspaceId: workspace.id, cookies: editor.cookies };
    const project = await ctx.gql(
      'mutation { createProject(input: { name: "Launch" }) { id status { id } } }',
      scope,
    );
    expectNoGraphQLErrors(project);
    const projectId = project.body.data.createProject.id as string;
    const [status] = await workspaceIssueStatuses(scope);
    const created = await ctx.gql(
      `mutation ($input: CreateIssueInput!) {
        createIssue(input: $input) {
          id status { id } project { id } history(first: 1) { edges { node { title } } }
        }
      }`,
      {
        ...scope,
        variables: {
          input: { title: 'Launch notes', projectId, statusId: status.id },
        },
      },
    );
    expectNoGraphQLErrors(created);
    const issue = created.body.data.createIssue;
    expect(issue.project.id).toBe(projectId);
    expect(issue.history.edges[0].node.title).toBe('Launch notes');

    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Issue editor',
      permissions: ['ISSUE__WRITE'],
    });
    const restricted = {
      workspaceId: workspace.id,
      bearerToken: key.apiKey,
      variables: { id: issue.id },
    };
    expectNoGraphQLErrors(
      await ctx.gql(
        'mutation ($id: ID!) { updateIssue(id: $id, input: { title: "Edited" }) { id } }',
        restricted,
      ),
    );
    const edited = await ctx.gql(
      'query ($id: ID!) { issue(id: $id) { title } }',
      restricted,
    );
    expectNoGraphQLErrors(edited);
    expect(edited.body.data.issue.title).toBe('Edited');
    for (const field of [
      'project { id }',
      'status { id }',
      'history(first: 1) { edges { cursor } }',
    ]) {
      const result = await ctx.gql(
        `query ($id: ID!) { issue(id: $id) { ${field} } }`,
        restricted,
      );
      expect(result.body.errors?.[0]?.extensions.code, field).toBe('FORBIDDEN');
    }
    const denied = await ctx.gql(
      'mutation { createProject(input: { name: "Restricted" }) { id } }',
      restricted,
    );
    expect(denied.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
  });
});
