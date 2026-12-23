import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Issue filtering, search, estimates, and issue statuses (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    addWorkspaceMember,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  it('isolates project archives, issue assignments and filters, and workflow changes by workspace', async () => {
    const owner = await createAuthenticatedUser('Workflow owner');
    const peer = await createAuthenticatedUser('Workflow member');
    const home = await createWorkspace(owner, 'Workflow home');
    const foreign = await createWorkspace(owner, 'Workflow outside');
    const assignee = await addWorkspaceMember(owner, home.id, peer.email);
    const scope = { workspaceId: home.id, cookies: owner.cookies };
    const outside = { workspaceId: foreign.id, cookies: owner.cookies };
    const foreignMembership = await gql(
      'query { currentWorkspaceMember { id } }',
      outside,
    );
    const foreignId = foreignMembership.body.data.currentWorkspaceMember
      .id as string;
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
    ).toEqual(['Backlog', 'Todo', 'Ready', 'In progress', 'Done', 'Canceled']);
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

    for (const [type, name] of [
      ['TRIAGE', 'Triage'],
      ['DUPLICATE', 'Duplicate'],
    ] as const) {
      const response = await gql(createState, {
        ...scope,
        variables: { input: { type, name } },
      });
      expectNoGraphQLErrors(response);
      expect(response.body.data.issueStatusCreate).toMatchObject({
        type,
        name,
      });
    }
    const orderedTypes = (await workspaceIssueStatuses(scope)).map(
      ({ type }) => type,
    );
    expect(orderedTypes.at(0)).toBe('TRIAGE');
    expect(orderedTypes.at(-1)).toBe('DUPLICATE');

    const backlogStatus = statuses.find((status) => status.type === 'BACKLOG');
    const inProgressStatus = statuses.find(
      (status) => status.type === 'STARTED',
    );
    const doneStatus = statuses.find((status) => status.type === 'COMPLETED');
    const canceledStatus = statuses.find(
      (status) => status.type === 'CANCELED',
    );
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
    for (const badEstimate of [0, -1, 101]) {
      const invalidEstimate = await gql(issueCreate, {
        ...scope,
        variables: { input: { ...fields, estimate: badEstimate } },
      });
      expect(invalidEstimate.body.errors?.[0].extensions.code).toBe(
        'BAD_USER_INPUT',
      );
    }
    const wrongAssignee = await gql(issueCreate, {
      ...scope,
      variables: { input: { ...fields, assigneeId: foreignId } },
    });
    expect(wrongAssignee.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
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
    await expect(
      ctx.migrationOrm.em.execute(
        'update issue set estimate = 0 where id = ?',
        [issueId],
      ),
    ).rejects.toThrow('issue_estimate_check');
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
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { startedAt completedAt canceledAt } }',
        {
          ...scope,
          variables: { id: issueId, input: { statusId } },
        },
      ),
    );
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

    const projectSearchRes = await gql(
      'query ($q: String!) { projects(first: 10, query: $q) { edges { node { id } } } projectsCount(query: $q) { count } }',
      { ...scope, variables: { q: 'Launch' } },
    );
    expectNoGraphQLErrors(projectSearchRes);
    expect(projectSearchRes.body.data.projects.edges).toEqual([
      { node: { id: projectId } },
    ]);
    expect(projectSearchRes.body.data.projectsCount.count).toBe(1);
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
