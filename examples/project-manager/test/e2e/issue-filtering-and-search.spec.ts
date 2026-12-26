import { randomUUID } from 'node:crypto';

import { setupIssueWorkflow } from '../issue-workflow.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Issue filtering and search (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createWorkspaceApiKey } = createWorkspaceAuthHelpers(ctx);
  it('filters and searches workspace issues and comments', async () => {
    const {
      owner,
      home,
      scope,
      assignee,
      fields,
      issueCreate,
      issueId,
      statusId,
      inProgressStatus,
    } = await setupIssueWorkflow(ctx);
    const rollout100xRes = await gql(issueCreate, {
      ...scope,
      variables: {
        input: { ...fields, title: 'Review 100x rollout', projectId: null },
      },
    });
    expectNoGraphQLErrors(rollout100xRes);
    const rollout100xId = rollout100xRes.body.data.issueCreate.id as string;
    const label = await gql(
      'mutation { issueLabelCreate(input: { name: "Release", color: "#2563eb" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(label);
    const labelId = label.body.data.issueLabelCreate.id as string;
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: issueId, input: { labelIdsToAdd: [labelId] } },
        },
      ),
    );
    const statusIssues = await gql(
      'query ($filter: IssueFilter, $query: String) { selectedWorkspace { issueStatuses(first: 10) { edges { node { id issues(first: 1, filter: $filter, query: $query) { edges { node { id } } } } } } } }',
      {
        ...scope,
        variables: { filter: { label_id: labelId }, query: '100%' },
      },
    );
    expectNoGraphQLErrors(statusIssues);
    const statusPages = statusIssues.body.data.selectedWorkspace.issueStatuses
      .edges as {
      node: { id: string; issues: { edges: { node: { id: string } }[] } };
    }[];
    expect(
      statusPages.flatMap(({ node }) =>
        node.issues.edges.map((edge) => ({
          statusId: node.id,
          issueId: edge.node.id,
        })),
      ),
    ).toEqual([{ statusId, issueId }]);
    const filter =
      'query ($filter: IssueFilter, $query: String) { issues(first: 10, filter: $filter, query: $query) { edges { node { id } } } issuesCount(filter: $filter, query: $query) { count } }';
    for (const [query, issueFilter, ids] of [
      ['100%', null, [issueId]],
      ['rollout', { label_id: labelId }, [issueId]],
      ['#1', { label_id: labelId }, [issueId]],
      ['#1', { label_id: randomUUID() }, []],
      ['% missing', { label_id: labelId }, []],
    ] as const) {
      const matches = await gql(filter, {
        ...scope,
        variables: { filter: issueFilter, query },
      });
      expectNoGraphQLErrors(matches);
      expect(matches.body.data.issues.edges).toEqual(
        ids.map((id) => ({ node: { id } })),
      );
      expect(matches.body.data.issuesCount.count).toBe(ids.length);
    }

    // Verify multi-dimensional filtering, full-text search across Issue/Project/Comment, sorting, and label ACLs.
    const secondIssueRes = await gql(issueCreate, {
      ...scope,
      variables: {
        input: {
          title: 'Plan capacity',
          description: 'Runbook notes for database failover',
          priority: 1,
          estimate: 8,
          dueDate: '2027-01-15',
          statusId: inProgressStatus.id,
          projectId: null,
          assigneeId: null,
        },
      },
    });
    expectNoGraphQLErrors(secondIssueRes);
    const secondIssueId = secondIssueRes.body.data.issueCreate.id as string;

    for (const [variables, expectedIds] of [
      [{ query: 'failover' }, [secondIssueId]],
      [{ query: 'status_type:"STARTED" failover' }, [secondIssueId]],
      [{ query: 'priority: 1' }, [secondIssueId]],
      [{ query: 'estimate:>=8' }, [secondIssueId]],
      [{ query: 'due_date:2027-01-15' }, [secondIssueId]],
      [{ filter: { due_date: '2027-01-15' } }, [secondIssueId]],
      [{ query: 'due_date:<2027-02-01' }, [secondIssueId]],
      [{ filter: { status_type: { $in: ['STARTED'] } } }, [secondIssueId]],
      [
        { filter: { assignee_id: { $eq: null } } },
        [secondIssueId, rollout100xId],
      ],
      [
        { filter: { assignee_id: assignee.id, status_id: statusId } },
        [issueId],
      ],
      [{ filter: { project_id: { $eq: null }, priority: 1 } }, [secondIssueId]],
      [{ filter: { estimate: { $gte: 8 } } }, [secondIssueId]],
      [
        { filter: { label_id: { $ne: labelId } } },
        [secondIssueId, rollout100xId],
      ],
      [{ filter: { label_id: { $eq: null } } }, [secondIssueId, rollout100xId]],
      [
        {
          filter: {
            created_by_id: { $ne: null },
            due_date: { $lt: '2027-02-01' },
          },
        },
        [secondIssueId],
      ],
    ] as const) {
      const filtered = await gql(filter, { ...scope, variables });
      expectNoGraphQLErrors(filtered);
      expect(filtered.body.data.issues.edges).toEqual(
        expectedIds.map((id) => ({ node: { id } })),
      );
      expect(filtered.body.data.issuesCount.count).toBe(expectedIds.length);
    }

    const sortedByEstimate = await gql(
      'query { issues(first: 10, orderBy: { field: ESTIMATE, direction: DESC }) { edges { node { id estimate } } } }',
      scope,
    );
    expectNoGraphQLErrors(sortedByEstimate);
    expect(
      sortedByEstimate.body.data.issues.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      )[0],
    ).toBe(secondIssueId);

    for (const badVars of [
      { filter: { status_id: 'not-a-uuid' } },
      { filter: { status_type: 'INVALID_CATEGORY' } },
      { filter: { priority: 999999999999 } },
      { filter: { label_id: 'not-a-uuid' } },
      { query: 'status_type:"INVALID_CATEGORY"' },
      { query: 'priority:1.5' },
      { query: 'number:1e20' },
      { query: 'priority:"999999999999"' },
      { query: 'status_id:"null"' },
      { query: `status_id:"${issueId}\\"not-a-uuid"` },
    ]) {
      const invalidFilterRes = await gql(filter, {
        ...scope,
        variables: badVars,
      });
      expect(invalidFilterRes.body.errors?.[0].extensions.code).toBe(
        'BAD_USER_INPUT',
      );
    }

    const issueOnlyKey = await createWorkspaceApiKey(owner, home.id, {
      name: 'Issue manager without label read',
      permissions: ['ISSUE__MANAGE'],
    });
    for (const input of [
      { labelIdsToAdd: [labelId] },
      { labelIdsToRemove: [labelId] },
    ]) {
      const denied = await gql(
        'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { id } }',
        {
          workspaceId: home.id,
          bearerToken: issueOnlyKey.apiKey,
          variables: { id: issueId, input },
        },
      );
      expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }
    for (const labelAttempt of [
      { filter: { label_id: labelId } },
      { query: `label_id:${labelId}` },
    ]) {
      const denied = await gql(filter, {
        workspaceId: home.id,
        bearerToken: issueOnlyKey.apiKey,
        variables: labelAttempt,
      });
      expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }

    const issueCommentCreated = await gql(
      'mutation ($input: IssueCommentCreateInput!) { issueCommentCreate(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: {
            issueId: secondIssueId,
            body: 'Investigated primary failover telemetry',
          },
        },
      },
    );
    expectNoGraphQLErrors(issueCommentCreated);
    const commentId = issueCommentCreated.body.data.issueCommentCreate
      .id as string;
    const commentSearch = await gql(
      'query ($id: ID!, $q: String!) { issue(id: $id) { comments(first: 10, query: $q) { edges { node { id } } } } }',
      { ...scope, variables: { id: secondIssueId, q: 'telemetry' } },
    );
    expectNoGraphQLErrors(commentSearch);
    expect(commentSearch.body.data.issue.comments.edges).toEqual([
      { node: { id: commentId } },
    ]);
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: IssueCommentUpdateInput!) { issueCommentUpdate(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: {
            id: commentId,
            input: { body: 'Resolved replica latency spike' },
          },
        },
      ),
    );
    const updatedCommentSearch = await gql(
      'query ($id: ID!, $old: String!, $fresh: String!) { issue(id: $id) { stale: comments(first: 10, query: $old) { edges { node { id } } } updated: comments(first: 10, query: $fresh) { edges { node { id } } } } }',
      {
        ...scope,
        variables: { id: secondIssueId, old: 'telemetry', fresh: 'replica' },
      },
    );
    expectNoGraphQLErrors(updatedCommentSearch);
    expect(updatedCommentSearch.body.data.issue).toEqual({
      stale: { edges: [] },
      updated: { edges: [{ node: { id: commentId } }] },
    });

    const cleared = await gql(
      'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { assignee { id } dueDate estimate } }',
      {
        ...scope,
        variables: {
          id: issueId,
          input: { assigneeId: null, dueDate: null, estimate: null },
        },
      },
    );
    expectNoGraphQLErrors(cleared);
    expect(cleared.body.data.issueUpdate).toEqual({
      assignee: null,
      dueDate: null,
      estimate: null,
    });
  });

  it('updates project search results and isolates archive and restore by workspace', async () => {
    const { scope, outside, projectId, issueId, doneStatus } =
      await setupIssueWorkflow(ctx);
    const projectSearchRes = await gql(
      'query ($q: String!) { projects(first: 10, query: $q) { edges { node { id } } } projectsCount(query: $q) { count } }',
      { ...scope, variables: { q: 'Launch' } },
    );
    expectNoGraphQLErrors(projectSearchRes);
    expect(projectSearchRes.body.data.projects.edges).toEqual([
      { node: { id: projectId } },
    ]);
    expect(projectSearchRes.body.data.projectsCount.count).toBe(1);
    const edit =
      'mutation ($id: ID!, $input: ProjectUpdateInput!) { projectUpdate(id: $id, input: $input) { name } }';
    const change = {
      id: projectId,
      input: {
        name: 'Updated launch',
        description: 'PostgreSQL search rollout',
      },
    };
    expectNoGraphQLErrors(await gql(edit, { ...scope, variables: change }));
    const editedProjectSearch = await gql(
      'query ($q: String!) { projects(first: 10, query: $q) { edges { node { id } } } projectsCount(query: $q) { count } }',
      { ...scope, variables: { q: 'PostgreSQL' } },
    );
    expectNoGraphQLErrors(editedProjectSearch);
    expect(editedProjectSearch.body.data.projects.edges).toEqual([
      { node: { id: projectId } },
    ]);
    expect(editedProjectSearch.body.data.projectsCount.count).toBe(1);
    const archive =
      'mutation ($id: ID!) { projectArchive(id: $id) { archivedAt archivedBy { id } trashedAt } }';
    expect(
      (await gql(archive, { ...outside, variables: { id: projectId } })).body
        .errors?.[0].extensions.code,
    ).toBe('NOT_FOUND');
    expectNoGraphQLErrors(
      await gql(
        `mutation { issueUpdate(id:"${issueId}",input:{statusId:"${doneStatus.id}"}){id} }`,
        scope,
      ),
    );
    const archived = await gql(archive, {
      ...scope,
      variables: { id: projectId },
    });
    expectNoGraphQLErrors(archived);
    expect(archived.body.data.projectArchive).toEqual({
      archivedAt: expect.any(String),
      archivedBy: { id: expect.any(String) },
      trashedAt: null,
    });
    expect(
      (await gql(edit, { ...scope, variables: change })).body.errors?.[0]
        .extensions.code,
    ).toBe('CONFLICT');
    const visibility = await gql(
      'query { active: projectsCount { count } all: projectsCount(includeArchived: true) { count } }',
      scope,
    );
    expectNoGraphQLErrors(visibility);
    expect(visibility.body.data).toEqual({
      active: { count: 0 },
      all: { count: 1 },
    });
    const restored = await gql(
      'mutation ($id: ID!) { projectUnarchive(id: $id) { archivedAt trashedAt issues(first: 10) { edges { node { id } } } } }',
      {
        ...scope,
        variables: { id: projectId },
      },
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.projectUnarchive).toEqual({
      archivedAt: null,
      trashedAt: null,
      issues: { edges: [{ node: { id: issueId } }] },
    });
  });
});
