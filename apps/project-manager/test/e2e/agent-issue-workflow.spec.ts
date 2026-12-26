import assert from 'node:assert/strict';

import { setupAgentTools } from '../agent-tools.fixture.js';
import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Agent issue workflow (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { workspaceIssueStatuses } = createWorkspaceAuthHelpers(ctx);
  it('updates, orders and links issues and manages their projects through tools', async () => {
    const { owner, workspace, home, reader, writer, runTools } =
      await setupAgentTools(ctx);
    const workspaceScope = {
      workspaceId: workspace.id,
      cookies: owner.cookies,
    };
    const statusesForWorkspace = await workspaceIssueStatuses(workspaceScope);
    const statusId = statusesForWorkspace.find(
      ({ type }) => type === 'BACKLOG',
    )?.id;
    const doneStatusId = statusesForWorkspace.find(
      ({ type }) => type === 'COMPLETED',
    )?.id;
    assert.ok(statusId && doneStatusId);
    const labels = await runTools([
      {
        name: 'create_issue_label',
        arguments: { name: 'Deployment', color: '#245988' },
      },
    ]);
    expect(labels.outputs).toEqual([
      expect.objectContaining({ id: expect.any(String), name: 'Deployment' }),
    ]);
    const labelId = labels.outputs?.[0].id as string;
    const update = await runTools(
      [
        {
          name: 'update_issue',
          arguments: {
            id: home.issueId,
            input: {
              title: 'Release notes',
              labelIdsToAdd: [labelId],
              projectId: null,
              dueDate: '2027-02-28',
              estimate: 5,
            },
          },
        },
        { name: 'get_issue', arguments: { id: home.issueId } },
        {
          name: 'update_issue',
          arguments: {
            id: home.issueId,
            input: { statusId: doneStatusId },
          },
        },
      ],
      writer.apiKey,
    );
    expect(update.available).toContain('update_issue');
    expect(update.outputs).toEqual([
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueDate: '2027-02-28',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueDate: '2027-02-28',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        statusId: doneStatusId,
        estimate: 5,
        startedAt: null,
        completedAt: expect.any(String),
        canceledAt: null,
      }),
    ]);
    const anchor = await gql(
      'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { id } }',
      {
        ...workspaceScope,
        variables: {
          input: { title: 'Reorder anchor', statusId, priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(anchor);
    const neighborId = anchor.body.data.issueCreate.id as string;
    const manualOrder = await runTools(
      [
        {
          name: 'move_issue',
          arguments: {
            id: home.issueId,
            input: { beforeId: neighborId },
          },
        },
        { name: 'list_issues', arguments: { orderBy: 'POSITION' } },
      ],
      writer.apiKey,
    );
    expect(manualOrder.available).toContain('move_issue');
    expect(manualOrder.outputs).toEqual([
      expect.objectContaining({ id: home.issueId }),
      {
        issues: [
          expect.objectContaining({ id: home.issueId }),
          expect.objectContaining({ id: neighborId }),
        ],
        nextCursor: null,
      },
    ]);
    const projectSearch = await runTools(
      [
        {
          name: 'list_issues',
          arguments: {
            query: '#1',
            statusType: 'COMPLETED',
            labelId,
            assigneeId: null,
            priority: 0,
            estimate: 5,
            orderBy: 'ESTIMATE',
          },
        },
        {
          name: 'count_issues',
          arguments: { statusType: 'COMPLETED', labelId, estimate: 5 },
        },
        { name: 'list_projects', arguments: { query: 'release' } },
        { name: 'count_projects', arguments: { query: 'release' } },
      ],
      reader.apiKey,
    );
    expect(projectSearch.outputs).toEqual([
      {
        issues: [expect.objectContaining({ id: home.issueId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
      {
        projects: [expect.objectContaining({ id: home.projectId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
    const lifecycle = await runTools(
      [
        { name: 'archive_issue', arguments: { id: home.issueId } },
        { name: 'delete_issue', arguments: { id: home.issueId } },
        { name: 'unarchive_issue', arguments: { id: home.issueId } },
      ],
      writer.apiKey,
    );
    expect(lifecycle.outputs).toEqual([
      expect.objectContaining({ archivedAt: expect.any(String) }),
      { id: home.issueId },
      expect.objectContaining({
        id: home.issueId,
        archivedAt: null,
        trashedAt: null,
      }),
    ]);
    const projectLifecycle = await runTools(
      [
        { name: 'delete_project', arguments: { id: home.projectId } },
        { name: 'get_project', arguments: { id: home.projectId } },
        { name: 'unarchive_project', arguments: { id: home.projectId } },
        { name: 'get_project', arguments: { id: home.projectId } },
      ],
      writer.apiKey,
    );
    expect(projectLifecycle.outputs).toEqual([
      { id: home.projectId },
      expect.objectContaining({
        id: home.projectId,
        trashedAt: expect.any(String),
      }),
      { id: home.projectId },
      expect.objectContaining({ id: home.projectId, trashedAt: null }),
    ]);
    const projectChanges = await runTools(
      [
        {
          name: 'update_project',
          arguments: {
            id: home.projectId,
            input: { name: 'Release planning', priority: 3 },
          },
        },
        { name: 'archive_project', arguments: { id: home.projectId } },
        { name: 'list_projects', arguments: { includeArchived: true } },
      ],
      writer.apiKey,
    );
    expect(projectChanges.outputs).toEqual([
      { id: home.projectId, name: 'Release planning', archivedAt: null },
      {
        id: home.projectId,
        name: 'Release planning',
        archivedAt: expect.any(String),
      },
      {
        projects: [
          {
            id: home.projectId,
            name: 'Release planning',
            priority: 3,
            statusId: expect.any(String),
            archivedAt: expect.any(String),
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
    ]);
    const assignees = await runTools([
      { name: 'list_issue_assignees', arguments: {} },
    ]);
    expect(assignees.outputs).toEqual([
      {
        members: [{ id: expect.any(String), name: 'Agent tools owner' }],
        nextCursor: null,
      },
    ]);
    const statuses = await runTools([
      { name: 'list_issue_statuses', arguments: {} },
    ]);
    expect(statuses.outputs).toEqual([
      {
        statuses: expect.arrayContaining([
          expect.objectContaining({ name: 'Backlog' }),
        ]),
      },
    ]);

    const subIssue1 = await runTools(
      [
        {
          name: 'create_issue',
          arguments: {
            title: 'Agent sub-issue 1',
            statusId,
            parentId: home.issueId,
            priority: 0,
          },
        },
      ],
      writer.apiKey,
    );
    const subIssue2 = await runTools(
      [
        {
          name: 'create_issue',
          arguments: {
            title: 'Agent sub-issue 2',
            statusId,
            parentId: home.issueId,
            priority: 0,
          },
        },
      ],
      writer.apiKey,
    );
    const subId1 = (subIssue1.outputs?.[0] as { id: string } | undefined)?.id;
    const subId2 = (subIssue2.outputs?.[0] as { id: string } | undefined)?.id;
    expect(subId1).toEqual(expect.any(String));
    expect(subId2).toEqual(expect.any(String));

    const hierarchyAndRelations = await runTools(
      [
        {
          name: 'move_sub_issue',
          arguments: { id: subId2, input: { beforeId: subId1 } },
        },
        { name: 'list_issues', arguments: { parentId: home.issueId } },
        {
          name: 'create_issue_relation',
          arguments: {
            issueId: subId1,
            relatedIssueId: neighborId,
            type: 'RELATED',
          },
        },
      ],
      writer.apiKey,
    );
    expect(
      (
        hierarchyAndRelations.outputs?.[1] as
          | { issues: { id: string }[] }
          | undefined
      )?.issues.map((item) => item.id),
    ).toEqual([subId2, subId1]);
    const agentRelationId = (
      hierarchyAndRelations.outputs?.[2] as { id: string } | undefined
    )?.id;
    expect(agentRelationId).toEqual(expect.any(String));

    const relationUpdates = await runTools(
      [
        {
          name: 'update_issue_relation',
          arguments: {
            id: agentRelationId,
            input: {
              issueId: neighborId,
              relatedIssueId: subId1,
              type: 'BLOCKS',
            },
          },
        },
        { name: 'list_issue_relations', arguments: { issueId: subId1 } },
        { name: 'delete_issue_relation', arguments: { id: agentRelationId } },
        {
          name: 'update_issue',
          arguments: { id: subId1, input: { parentId: null } },
        },
      ],
      writer.apiKey,
    );
    expect(relationUpdates.outputs?.[0]).toEqual({
      id: agentRelationId,
      type: 'BLOCKS',
      issueId: neighborId,
      relatedIssueId: subId1,
    });
    expect(relationUpdates.outputs?.[1]).toMatchObject({
      inverseRelations: [
        expect.objectContaining({
          id: agentRelationId,
          type: 'BLOCKS',
          issueId: neighborId,
          relatedIssueId: subId1,
        }),
      ],
    });
    expect(relationUpdates.outputs?.[2]).toEqual({ id: agentRelationId });
    expect(relationUpdates.outputs?.[3]).toMatchObject({
      id: subId1,
      parentId: null,
      subIssuePosition: null,
    });
  });
});
