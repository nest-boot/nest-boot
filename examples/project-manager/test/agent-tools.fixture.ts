import { randomUUID } from 'node:crypto';

import request from 'supertest';

import { agentChatBody } from './agent-chat.fixture.js';
import {
  expectNoGraphQLErrors,
  type PostgresE2eContext,
  toCookieHeader,
} from './postgres-server.fixture.js';
import type { ScriptCall } from './workspace-agent-model.fixture.js';
import { createWorkspaceAuthHelpers } from './workspace-auth.fixture.js';

/**
 * Creates independent data and tool permissions for one agent scenario.
 * @param ctx - Server running the scripted workspace model.
 * @returns Workspace fixtures and the tool runner for this owner.
 */
export async function setupAgentTools(ctx: PostgresE2eContext) {
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    createUserApiKey,
  } = createWorkspaceAuthHelpers(ctx);
  const owner = await createAuthenticatedUser('Agent tools owner');
  const workspace = await createWorkspace(owner, 'Agent tools home');
  const foreign = await createWorkspace(owner, 'Agent tools foreign');
  /**
   * Creates a project and issue through the GraphQL entry points.
   * @param workspaceId - Workspace to seed.
   * @param title - Name for the project and issue.
   * @returns The seeded resource IDs.
   */
  async function seed(workspaceId: string, title: string) {
    const options = { workspaceId, cookies: owner.cookies };
    const [{ id: statusId }] = await workspaceIssueStatuses(options);
    const project = await gql(
      'mutation($input: ProjectCreateInput!) { projectCreate(input: $input) { id } }',
      {
        ...options,
        variables: { input: { name: title } },
      },
    );
    expectNoGraphQLErrors(project);
    const projectId = project.body.data.projectCreate.id as string;
    const issue = await gql(
      'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
      {
        ...options,
        variables: {
          input: { title, statusId, projectId, priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    return {
      projectId,
      issueId: issue.body.data.issueCreate.id as string,
    };
  }
  const home = await seed(workspace.id, 'Workspace release');
  const other = await seed(foreign.id, 'Foreign release');
  const readPermissions = [
    'ISSUE__READ',
    'ISSUE_LABEL__READ',
    'PROJECT__READ',
    'PROJECT_LABEL__READ',
    'ISSUE_COMMENT__READ',
    'PROJECT_COMMENT__READ',
    'WORKSPACE_FILE__READ',
    'ISSUE_STATUS__READ',
    'PROJECT_STATUS__READ',
  ];
  const reader = await createUserApiKey(owner, {
    name: 'Agent query key',
    permissions: readPermissions,
  });
  const writer = await createUserApiKey(owner, {
    name: 'Agent mutation key',
    permissions: [
      'ISSUE_STATUS__READ',
      'PROJECT_STATUS__READ',
      'ISSUE__WRITE',
      'ISSUE_LABEL__WRITE',
      'PROJECT__WRITE',
      'PROJECT_LABEL__WRITE',
      'ISSUE_COMMENT__WRITE',
      'PROJECT_COMMENT__WRITE',
      'WORKSPACE_FILE__WRITE',
    ],
  });
  /**
   * Drives the agent through a prescribed sequence of tool calls.
   * @param calls - Tool names and arguments the model should return.
   * @param apiKey - User key, or omit it to use the owner session.
   * @returns The tools offered to the model and their results.
   */
  async function runTools(calls: ScriptCall[], apiKey?: string) {
    const scriptId = randomUUID();
    await request(ctx.baseUrl)
      .post('/agent/chat')
      .set(
        apiKey
          ? { Authorization: `Bearer ${apiKey}` }
          : { Cookie: toCookieHeader(owner.cookies) },
      )
      .set('x-workspace', workspace.id)
      .send(agentChatBody(JSON.stringify({ scriptId, calls })))
      .expect(200);
    const run = ctx.workspaceAgentModel.runs.get(scriptId);
    expect(run?.outputs).toHaveLength(calls.length);
    return {
      available: run?.available,
      outputs: run?.outputs.map((output) =>
        typeof output === 'string' ? JSON.parse(output) : output,
      ),
    };
  }
  return { owner, workspace, foreign, home, other, reader, writer, runTools };
}
