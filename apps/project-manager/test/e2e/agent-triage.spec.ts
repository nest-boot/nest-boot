import { randomUUID } from 'node:crypto';

import { setupAgentTools } from '../agent-tools.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace assistant triage (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { createUserApiKey, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  it('delegates review with only the caller’s permitted read tools', async () => {
    const { owner, workspace, home, runTools } = await setupAgentTools(ctx);
    const reader = await createUserApiKey(owner, {
      name: 'Issue reviewer',
      permissions: ['ISSUE__READ'],
    });
    const scriptId = randomUUID();
    const prompt = JSON.stringify({
      scriptId,
      calls: [{ name: 'get_issue', arguments: { id: home.issueId } }],
    });
    const review = await runTools(
      [{ name: 'review_triage', arguments: { prompt } }],
      reader.apiKey,
    );
    expect(review.available).toContain('review_triage');
    expect(review.available).not.toContain('triage_issue');
    const delegated = ctx.agentModel.runs.get(scriptId);
    expect(delegated?.available.toSorted()).toEqual([
      'count_issues',
      'get_issue',
      'list_issue_relations',
      'list_issues',
    ]);
    expect(JSON.stringify(delegated?.outputs)).toContain(home.issueId);
    expect(review.outputs).toEqual([
      { review: 'Workspace request processed.' },
    ]);

    const history = await ctx.gql(
      'query { agentConversations(first: 10) { edges { node { id } } } }',
      { cookies: owner.cookies, workspaceId: workspace.id },
    );
    expectNoGraphQLErrors(history);
    expect(history.body.data.agentConversations.edges).toHaveLength(1);

    const projectReader = await createUserApiKey(owner, {
      name: 'Project reviewer',
      permissions: ['PROJECT__READ'],
    });
    const projects = await runTools([], projectReader.apiKey);
    expect(projects.available).not.toContain('review_triage');
  });

  it('keeps the reviewer read-only for owners and searches only the selected workspace', async () => {
    const { runTools, home, other } = await setupAgentTools(ctx);
    const scriptId = randomUUID();
    const prompt = JSON.stringify({
      scriptId,
      calls: [{ name: 'list_issues', arguments: {} }],
    });
    const main = await runTools([
      { name: 'review_triage', arguments: { prompt } },
    ]);
    expect(main.available).toContain('triage_issue');
    const review = ctx.agentModel.runs.get(scriptId);
    expect(review?.available).toContain('list_projects');
    expect(review?.available).toContain('list_issue_labels');
    expect(review?.available).toContain('list_issue_assignees');
    expect(
      review?.available.every((name) => /^(get|list|count)_/.test(name)),
    ).toBe(true);
    const results = JSON.stringify(review?.outputs);
    expect(results).toContain(home.issueId);
    expect(results).not.toContain(other.issueId);
  });

  it('uses the shared triage queues and applies explicit decisions to the selected issue', async () => {
    const { owner, workspace, writer, runTools } = await setupAgentTools(ctx);
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    expectNoGraphQLErrors(
      await ctx.gql(
        'mutation { workspaceSettingsUpdate(input: {triageEnabled: true}) { settings { triageEnabled } } }',
        scope,
      ),
    );
    const [triage] = await workspaceIssueStatuses(scope);
    const report = await ctx.gql(
      'mutation ($id: ID!) { issueCreate(input: { title: "Broken export", statusId: $id }) { id } }',
      { ...scope, variables: { id: triage.id } },
    );
    expectNoGraphQLErrors(report);
    const id = report.body.data.issueCreate.id as string;
    const until = new Date(Date.now() + 3600000).toISOString();
    const snooze = await runTools(
      [
        {
          name: 'triage_issue',
          arguments: { id, input: { action: 'SNOOZE', until } },
        },
        { name: 'list_issues', arguments: { triage: 'READY' } },
        { name: 'list_issues', arguments: { triage: 'SNOOZED' } },
        { name: 'count_issues', arguments: { triage: 'READY' } },
      ],
      writer.apiKey,
    );
    expect(snooze.outputs).toMatchObject([
      { id, triageSnoozedUntil: until },
      { issues: [] },
      { issues: [{ id }] },
      { count: 0 },
    ]);
    const accept = await runTools(
      [
        {
          name: 'triage_issue',
          arguments: { id, input: { action: 'ACCEPT' } },
        },
      ],
      writer.apiKey,
    );
    expect(accept.outputs).toMatchObject([{ id, triageSnoozedUntil: null }]);
    const saved = await ctx.gql(
      'query ($id: ID!) { issue(id: $id) { status { type } } }',
      {
        ...scope,
        variables: { id },
      },
    );
    expectNoGraphQLErrors(saved);
    expect(saved.body.data.issue.status.type).toBe('BACKLOG');
  });
});
