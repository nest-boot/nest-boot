import { setupIssueWorkflow } from '../issue-workflow.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';

describe('Issue lifecycle (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  it('validates estimates and assignment and preserves timestamps through archive and restore', async () => {
    const {
      scope,
      outside,
      fields,
      issueCreate,
      issueId,
      statusId,
      backlogStatus,
      inProgressStatus,
      doneStatus,
      canceledStatus,
    } = await setupIssueWorkflow(ctx);
    const foreignMembership = await gql(
      'query { currentWorkspaceMember { id } }',
      outside,
    );
    const foreignId = foreignMembership.body.data.currentWorkspaceMember
      .id as string;
    for (const badEstimate of [0, -1, 65]) {
      const invalidEstimate = await gql(issueCreate, {
        ...scope,
        variables: { input: { ...fields, estimate: badEstimate } },
      });
      expect(invalidEstimate.body.errors?.[0].extensions.code).toBe(
        badEstimate === 0 ? 'BAD_REQUEST' : 'BAD_USER_INPUT',
      );
    }
    const wrongAssignee = await gql(issueCreate, {
      ...scope,
      variables: { input: { ...fields, assigneeId: foreignId } },
    });
    expect(wrongAssignee.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    for (const invalid of [-1, 65]) {
      await expect(
        ctx.migrationOrm.em.execute(
          'update issue set estimate = ? where id = ?',
          [invalid, issueId],
        ),
      ).rejects.toThrow('issue_estimate_check');
    }
    const started = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { estimate startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { statusId: inProgressStatus.id } },
      },
    );
    expectNoGraphQLErrors(started);
    expect(started.body.data.issueUpdate).toEqual({
      estimate: 5,
      startedAt: expect.any(String),
      completedAt: null,
      canceledAt: null,
    });
    const startedAt = started.body.data.issueUpdate.startedAt as string;
    const completed = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { estimate startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { statusId: doneStatus.id } },
      },
    );
    expectNoGraphQLErrors(completed);
    expect(completed.body.data.issueUpdate).toEqual({
      estimate: 5,
      startedAt,
      completedAt: expect.any(String),
      canceledAt: null,
    });
    const reopened = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { statusId: inProgressStatus.id } },
      },
    );
    expectNoGraphQLErrors(reopened);
    expect(reopened.body.data.issueUpdate).toEqual({
      startedAt,
      completedAt: null,
      canceledAt: null,
    });
    const canceled = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { statusId: canceledStatus.id } },
      },
    );
    expectNoGraphQLErrors(canceled);
    expect(canceled.body.data.issueUpdate).toEqual({
      startedAt,
      completedAt: null,
      canceledAt: expect.any(String),
    });
    const resetBacklog = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { statusId: backlogStatus.id } },
      },
    );
    expectNoGraphQLErrors(resetBacklog);
    expect(resetBacklog.body.data.issueUpdate).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: null,
    });
    const directCanceled = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { statusId: canceledStatus.id } },
      },
    );
    expectNoGraphQLErrors(directCanceled);
    expect(directCanceled.body.data.issueUpdate).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: expect.any(String),
    });
    const preservedCanceledAt = directCanceled.body.data.issueUpdate
      .canceledAt as string;
    const archivedIssue = await gql(
      'mutation ($id: ID!) { issueArchive(id: $id) { startedAt completedAt canceledAt } }',
      { ...scope, variables: { id: issueId } },
    );
    expectNoGraphQLErrors(archivedIssue);
    expect(archivedIssue.body.data.issueArchive).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: preservedCanceledAt,
    });
    const unarchivedIssue = await gql(
      'mutation ($id: ID!) { issueUnarchive(id: $id) { startedAt completedAt canceledAt } }',
      { ...scope, variables: { id: issueId } },
    );
    expectNoGraphQLErrors(unarchivedIssue);
    expect(unarchivedIssue.body.data.issueUnarchive).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: preservedCanceledAt,
    });
    const reset = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      { ...scope, variables: { id: issueId, input: { statusId } } },
    );
    expectNoGraphQLErrors(reset);
    expect(reset.body.data.issueUpdate).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: null,
    });
  });
});
