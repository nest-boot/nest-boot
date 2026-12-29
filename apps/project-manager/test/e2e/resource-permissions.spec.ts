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
    setWorkspaceMemberRoles,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('grants daily work through membership and limits API keys to selected resources', async () => {
    const owner = await createAuthenticatedUser('Workspace owner');
    const editor = await createAuthenticatedUser('Workspace editor');
    const workspace = await createWorkspace(owner, 'Resource permissions');
    const member = await addWorkspaceMember(owner, workspace.id, editor.email);
    const scope = { workspaceId: workspace.id, cookies: editor.cookies };
    const project = await ctx.gql(
      'mutation { projectCreate(input: { name: "Launch" }) { id status { id } } }',
      scope,
    );
    expectNoGraphQLErrors(project);
    const projectId = project.body.data.projectCreate.id as string;
    const [status] = await workspaceIssueStatuses(scope);
    const created = await ctx.gql(
      `mutation ($input: IssueCreateInput!) {
        issueCreate(input: $input) {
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
    const issue = created.body.data.issueCreate;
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
        'mutation ($id: ID!) { issueUpdate(id: $id, input: { title: "Edited" }) { id } }',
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
      'mutation { projectCreate(input: { name: "Restricted" }) { id } }',
      restricted,
    );
    expect(denied.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');

    const purge =
      'mutation ($id: ID!) { issueDelete(id: $id, permanentlyDelete: true) }';
    const editorOptions = { ...scope, variables: { id: issue.id } };
    const asMember = await ctx.gql(purge, editorOptions);
    expect(asMember.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);
    const asWriter = await ctx.gql(purge, restricted);
    expect(asWriter.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
    const asAdmin = await ctx.gql(purge, editorOptions);
    expectNoGraphQLErrors(asAdmin);
    expect(asAdmin.body.data.issueDelete).toBe(issue.id);
  });

  it('exposes only readable features of the selected workspace in workflow settings', async () => {
    const owner = await createAuthenticatedUser('Workflow owner');
    const workspace = await createWorkspace(owner, 'Workflow visibility');
    expectNoGraphQLErrors(
      await ctx.gql(
        'mutation { workspaceSettingsUpdate(input: { cyclesEnabled: true, triageEnabled: true, triageRequirePriority: true }) { settings { cyclesEnabled triageEnabled } } }',
        { workspaceId: workspace.id, cookies: owner.cookies },
      ),
    );
    for (const permission of ['CYCLE__READ', 'ISSUE__READ', 'PROJECT__READ']) {
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: permission,
        permissions: [permission],
      });
      const response = await ctx.gql(
        '{ currentWorkspace { workflowSettings { cyclesEnabled triageEnabled triageRequirePriority } } }',
        { workspaceId: workspace.id, bearerToken: key.apiKey },
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data.currentWorkspace.workflowSettings).toEqual(
        permission === 'PROJECT__READ'
          ? null
          : {
              cyclesEnabled: permission === 'CYCLE__READ',
              triageEnabled: permission === 'ISSUE__READ',
              triageRequirePriority: permission === 'ISSUE__READ',
            },
      );
    }
  });

  it('allows each write grant to read and change only its resource', async () => {
    const owner = await createAuthenticatedUser('Configuration owner');
    const workspace = await createWorkspace(owner, 'Configuration');
    const other = await createWorkspace(owner, 'Other workspace');
    const startDate = new Date().toISOString().slice(0, 10);
    const operations = [
      {
        permission: 'ISSUE_STATUS__WRITE',
        read: '{ selectedWorkspace { issueStatuses(first: 1) { edges { node { id } } } } }',
        write:
          'mutation { issueStatusCreate(input: { type: TRIAGE, name: "Intake" }) { id } }',
      },
      {
        permission: 'PROJECT_STATUS__WRITE',
        read: '{ selectedWorkspace { projectStatuses(first: 1) { edges { node { id } } } } }',
        write:
          'mutation { projectStatusCreate(input: { type: PLANNED, name: "Ready" }) { id } }',
      },
      {
        permission: 'CYCLE__WRITE',
        read: '{ cycles(first: 1) { edges { node { id } } } }',
        write: `mutation { cyclesEnable(input: { startDate: "${startDate}", durationWeeks: 2 }) { id } }`,
      },
    ];
    for (const permission of [
      'WORKSPACE__UPDATE',
      ...operations.map((op) => op.permission),
    ]) {
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: permission,
        permissions: [permission],
      });
      const options = { workspaceId: workspace.id, bearerToken: key.apiKey };
      for (const operation of operations) {
        if (permission === operation.permission) {
          expectNoGraphQLErrors(await ctx.gql(operation.write, options));
          expectNoGraphQLErrors(await ctx.gql(operation.read, options));
          const outside = await ctx.gql(operation.write, {
            ...options,
            workspaceId: other.id,
          });
          expect(outside.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
        } else {
          const denied = await ctx.gql(operation.write, options);
          expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
        }
      }
    }
  });
});
