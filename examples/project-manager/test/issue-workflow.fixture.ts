import assert from 'node:assert/strict';

import {
  expectNoGraphQLErrors,
  type PostgresE2eContext,
} from './postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from './workspace-auth.fixture.js';

/**
 * Seeds a project with one assigned Todo issue and a separate workspace.
 * @param ctx - Server for this test.
 * @returns The two request scopes and initial issue data.
 */
export async function setupIssueWorkflow(ctx: PostgresE2eContext) {
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    workspaceIssueStatuses,
  } = createWorkspaceAuthHelpers(ctx);
  const owner = await createAuthenticatedUser('Workflow owner');
  const peer = await createAuthenticatedUser('Workflow member');
  const home = await createWorkspace(owner, 'Workflow home');
  const foreign = await createWorkspace(owner, 'Workflow outside');
  const assignee = await addWorkspaceMember(owner, home.id, peer.email);
  const scope = { workspaceId: home.id, cookies: owner.cookies };
  const outside = { workspaceId: foreign.id, cookies: owner.cookies };
  const statuses = await workspaceIssueStatuses(scope);
  const todo = statuses.find((status) => status.type === 'UNSTARTED');
  assert.ok(todo, 'Expected the default Todo issue status');
  const statusId = todo.id;
  const backlogStatus = statuses.find((status) => status.type === 'BACKLOG');
  const inProgressStatus = statuses.find((status) => status.type === 'STARTED');
  const doneStatus = statuses.find((status) => status.type === 'COMPLETED');
  const canceledStatus = statuses.find((status) => status.type === 'CANCELED');
  assert.ok(
    backlogStatus && inProgressStatus && doneStatus && canceledStatus,
    'Expected default issue statuses',
  );
  const project = await gql(
    'mutation { projectCreate(input: { name: "Launch" }) { id } }',
    scope,
  );
  expectNoGraphQLErrors(project);
  const projectId = project.body.data.projectCreate.id as string;
  const issueCreate =
    'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { id estimate dueDate startedAt completedAt canceledAt assignee { id } } }';
  const fields = {
    title: 'Review 100% rollout',
    priority: 0,
    estimate: 5,
    dueDate: '2027-02-28',
    statusId,
    projectId,
  };
  const issue = await gql(issueCreate, {
    ...scope,
    variables: { input: { ...fields, assigneeId: assignee.id } },
  });
  expectNoGraphQLErrors(issue);
  const issueId = issue.body.data.issueCreate.id as string;

  expect(issue.body.data.issueCreate).toEqual({
    id: issueId,
    estimate: 5,
    dueDate: '2027-02-28',
    startedAt: null,
    completedAt: null,
    canceledAt: null,
    assignee: { id: assignee.id },
  });

  return {
    owner,
    home,
    scope,
    outside,
    assignee,
    fields,
    issueCreate,
    issueId,
    projectId,
    statusId,
    backlogStatus,
    inProgressStatus,
    doneStatus,
    canceledStatus,
  };
}
