import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

/**
 * Selects an issue status matching the requested lifecycle category.
 * @param statuses - Available workspace issue statuses.
 * @param type - Desired `IssueStatusType` string.
 * @returns Matching issue status summary.
 */
function requireStatusByType(
  statuses: readonly { id: string; name: string; type: string }[],
  type: string,
) {
  const match = statuses.find((status) => status.type === type);
  if (!match) {
    throw new Error(`Missing issue status of type ${type}`);
  }
  return match;
}

describe('Issue sub-issues hierarchy and ordering (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql, runRetentionSchedules } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  const createIssue = async (
    scope: { cookies: string[]; workspaceId: string },
    input: Record<string, unknown>,
  ) => {
    const res = await gql(
      `mutation ($input: CreateIssueInput!) {
        createIssue(input: $input) {
          id
          number
          title
          position
          subIssuePosition
          parent { id }
          status { id type }
        }
      }`,
      { ...scope, variables: { input } },
    );
    expectNoGraphQLErrors(res);
    return res.body.data.createIssue as {
      id: string;
      number: number;
      title: string;
      position: string;
      subIssuePosition: string | null;
      parent: { id: string } | null;
      status: { id: string; type: string };
    };
  };

  it('manages sub-issue hierarchies, decoupled subIssuePosition ordering, cycle checks, and parent cleanup', async () => {
    const owner = await createAuthenticatedUser('Hierarchy Owner');
    const home = await createWorkspace(owner, 'Hierarchy Home');
    const foreign = await createWorkspace(owner, 'Hierarchy Foreign');
    const scope = { cookies: owner.cookies, workspaceId: home.id };
    const foreignScope = { cookies: owner.cookies, workspaceId: foreign.id };

    const statuses = await workspaceIssueStatuses(scope);
    const [foreignStatus] = await workspaceIssueStatuses(foreignScope);
    const todoStatus = requireStatusByType(statuses, 'UNSTARTED');
    const startedStatus = requireStatusByType(statuses, 'STARTED');
    const doneStatus = requireStatusByType(statuses, 'COMPLETED');
    const canceledStatus = requireStatusByType(statuses, 'CANCELED');

    const parent = await createIssue(scope, {
      title: 'Parent epic',
      statusId: todoStatus.id,
      priority: 1,
    });
    expect(parent.subIssuePosition).toBeNull();

    const child1 = await createIssue(scope, {
      title: 'Child task 1',
      statusId: todoStatus.id,
      parentId: parent.id,
      priority: 2,
    });
    const child2 = await createIssue(scope, {
      title: 'Child task 2',
      statusId: todoStatus.id,
      parentId: parent.id,
      priority: 2,
    });
    const child3 = await createIssue(scope, {
      title: 'Child task 3',
      statusId: todoStatus.id,
      parentId: parent.id,
      priority: 2,
    });
    expect(child1.subIssuePosition).toEqual(expect.any(String));
    expect(child2.subIssuePosition).toEqual(expect.any(String));
    expect(child3.subIssuePosition).toEqual(expect.any(String));
    expect(
      (child1.subIssuePosition ?? '') < (child2.subIssuePosition ?? ''),
    ).toBe(true);
    expect(
      (child2.subIssuePosition ?? '') < (child3.subIssuePosition ?? ''),
    ).toBe(true);

    const grandchild = await createIssue(scope, {
      title: 'Grandchild task',
      statusId: todoStatus.id,
      parentId: child1.id,
      priority: 3,
    });
    const foreignIssue = await createIssue(foreignScope, {
      title: 'Foreign issue',
      statusId: foreignStatus.id,
      priority: 0,
    });

    const inspectHierarchy = async () => {
      const res = await gql(
        `query ($parentId: ID!, $childId: ID!) {
          parent: issue(id: $parentId) {
            id
            children(first: 10) {
              edges { node { id title position subIssuePosition status { type } } }
            }
          }
          child: issue(id: $childId) {
            id
            parent { id number status { type } }
          }
          globalByPosition: issues(
            first: 10
            orderBy: { field: POSITION, direction: ASC }
          ) {
            edges { node { id } }
          }
        }`,
        { ...scope, variables: { parentId: parent.id, childId: child1.id } },
      );
      expectNoGraphQLErrors(res);
      return res.body.data;
    };

    const initial = await inspectHierarchy();
    expect(
      initial.parent.children.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).toEqual([child1.id, child2.id, child3.id]);
    expect(initial.child.parent).toEqual({
      id: parent.id,
      number: parent.number,
      status: { type: 'UNSTARTED' },
    });
    const initialGlobalOrder = initial.globalByPosition.edges.map(
      ({ node }: { node: { id: string } }) => node.id,
    );
    expect(initialGlobalOrder).toEqual([
      grandchild.id,
      child3.id,
      child2.id,
      child1.id,
      parent.id,
    ]);

    // moveSubIssue reorders sibling sub-issues without modifying global `position`
    const moveSubBefore = await gql(
      `mutation ($id: ID!, $input: MoveIssueInput!) {
        moveSubIssue(id: $id, input: $input) { id position subIssuePosition }
      }`,
      {
        ...scope,
        variables: { id: child3.id, input: { beforeId: child1.id } },
      },
    );
    expectNoGraphQLErrors(moveSubBefore);
    expect(moveSubBefore.body.data.moveSubIssue.position).toBe(child3.position);

    const afterSubReorder = await inspectHierarchy();
    expect(
      afterSubReorder.parent.children.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).toEqual([child3.id, child1.id, child2.id]);
    expect(
      afterSubReorder.globalByPosition.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).toEqual(initialGlobalOrder);

    // moveIssue reorders global `position` without modifying `subIssuePosition`
    const moveGlobal = await gql(
      `mutation ($id: ID!, $input: MoveIssueInput!) {
        moveIssue(id: $id, input: $input) { id position subIssuePosition }
      }`,
      {
        ...scope,
        variables: { id: child1.id, input: { beforeId: grandchild.id } },
      },
    );
    expectNoGraphQLErrors(moveGlobal);
    const afterGlobalMove = await inspectHierarchy();
    expect(
      afterGlobalMove.parent.children.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).toEqual([child3.id, child1.id, child2.id]);
    expect(
      afterGlobalMove.globalByPosition.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).toEqual([child1.id, grandchild.id, child3.id, child2.id, parent.id]);

    // Invalid moveSubIssue requests are rejected
    for (const [badId, badInput] of [
      [parent.id, { beforeId: child1.id }],
      [child1.id, { beforeId: grandchild.id }],
      [child1.id, { beforeId: child1.id }],
      [child1.id, {}],
    ] as const) {
      const badMove = await gql(
        'mutation ($id: ID!, $input: MoveIssueInput!) { moveSubIssue(id: $id, input: $input) { id } }',
        { ...scope, variables: { id: badId, input: badInput } },
      );
      expect(badMove.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }

    // Unlinking a sub-issue clears subIssuePosition; re-linking appends after existing siblings
    const unlinked = await gql(
      `mutation ($id: ID!, $input: UpdateIssueInput!) {
        updateIssue(id: $id, input: $input) { id subIssuePosition parent { id } }
      }`,
      {
        ...scope,
        variables: { id: child2.id, input: { parentId: null } },
      },
    );
    expectNoGraphQLErrors(unlinked);
    expect(unlinked.body.data.updateIssue).toEqual({
      id: child2.id,
      subIssuePosition: null,
      parent: null,
    });

    const relinked = await gql(
      `mutation ($id: ID!, $input: UpdateIssueInput!) {
        updateIssue(id: $id, input: $input) { id subIssuePosition parent { id } }
      }`,
      {
        ...scope,
        variables: { id: child2.id, input: { parentId: parent.id } },
      },
    );
    expectNoGraphQLErrors(relinked);
    expect(relinked.body.data.updateIssue.subIssuePosition).toEqual(
      expect.any(String),
    );

    for (const extraChildId of [child2.id, child3.id]) {
      expectNoGraphQLErrors(
        await gql(
          'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
          {
            ...scope,
            variables: { id: extraChildId, input: { parentId: null } },
          },
        ),
      );
    }

    // State transitions reflect on parent.children status categories
    for (const [nextStatus, expectedType] of [
      [startedStatus, 'STARTED'],
      [doneStatus, 'COMPLETED'],
      [canceledStatus, 'CANCELED'],
    ] as const) {
      const updated = await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: child1.id, input: { statusId: nextStatus.id } },
        },
      );
      expectNoGraphQLErrors(updated);
      const afterState = await inspectHierarchy();
      expect(afterState.parent.children.edges).toMatchObject([
        { node: { id: child1.id, status: { type: expectedType } } },
      ]);
    }

    // Filter issues by parent_id (null vs parent.id) and search query `parent_id:<uuid>`
    const topLevelByFilter = await gql(
      'query ($filter: IssueFilter) { issues(first: 10, filter: $filter) { edges { node { id } } } }',
      { ...scope, variables: { filter: { parent_id: { $eq: null } } } },
    );
    expectNoGraphQLErrors(topLevelByFilter);
    expect(
      topLevelByFilter.body.data.issues.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).toEqual(expect.arrayContaining([parent.id, child2.id, child3.id]));
    expect(
      topLevelByFilter.body.data.issues.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      ),
    ).not.toContain(child1.id);

    const childrenByQuery = await gql(
      'query ($query: String) { issues(first: 10, query: $query) { edges { node { id } } } }',
      { ...scope, variables: { query: `parent_id:${parent.id}` } },
    );
    expectNoGraphQLErrors(childrenByQuery);
    expect(childrenByQuery.body.data.issues.edges).toEqual([
      { node: { id: child1.id } },
    ]);

    // Self-parent, multi-hop ancestor cycle, cross-workspace parent, and archived parent are rejected
    for (const badParentId of [parent.id, grandchild.id, foreignIssue.id]) {
      const cycleRes = await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: parent.id, input: { parentId: badParentId } },
        },
      );
      expect(cycleRes.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }

    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { archiveIssue(id: $id) { id } }', {
        ...scope,
        variables: { id: parent.id },
      }),
    );
    const archivedParentRes = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: {
            title: 'Rejected child',
            statusId: todoStatus.id,
            parentId: parent.id,
            priority: 0,
          },
        },
      },
    );
    expect(archivedParentRes.body.errors?.[0].extensions.code).toBe(
      'BAD_REQUEST',
    );
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { unarchiveIssue(id: $id) { id } }', {
        ...scope,
        variables: { id: parent.id },
      }),
    );

    const [concurrentChild, concurrentParentUpdate] = await Promise.all([
      gql(
        'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id parent { id } } }',
        {
          ...scope,
          variables: {
            input: {
              title: 'Concurrent child',
              statusId: todoStatus.id,
              parentId: parent.id,
              priority: 0,
            },
          },
        },
      ),
      gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id title } }',
        {
          ...scope,
          variables: {
            id: parent.id,
            input: { title: 'Parent concurrently updated' },
          },
        },
      ),
    ]);
    expectNoGraphQLErrors(concurrentChild);
    expectNoGraphQLErrors(concurrentParentUpdate);
    const concurrentChildId = concurrentChild.body.data.createIssue
      .id as string;

    // Permanently deleting a parent detaches its child's parent_id and sub_issue_position
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { deleteIssue(id: $id, permanentlyDelete: true) }',
        { ...scope, variables: { id: child1.id } },
      ),
    );
    const afterPermanentDelete = await gql(
      'query ($id: ID!) { issue(id: $id) { id subIssuePosition parent { id } history(first: 1) { edges { node { parentId subIssuePosition changedFields } } } } }',
      { ...scope, variables: { id: grandchild.id } },
    );
    expectNoGraphQLErrors(afterPermanentDelete);
    expect.soft(afterPermanentDelete.body.data.issue).toEqual({
      id: grandchild.id,
      subIssuePosition: null,
      parent: null,
      history: {
        edges: [
          {
            node: {
              parentId: null,
              subIssuePosition: null,
              changedFields: expect.arrayContaining([
                'parent',
                'subIssuePosition',
              ]),
            },
          },
        ],
      },
    });

    // Retention purge of an expired trashed parent also detaches its remaining sub-issues cleanly
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { deleteIssue(id: $id) }', {
        ...scope,
        variables: { id: parent.id },
      }),
    );
    await ctx.migrationOrm.em
      .getConnection()
      .execute(
        "update issue set trashed_at = now() - interval '31 days' where id = ?",
        [parent.id],
      );
    await runRetentionSchedules(['IssueRetentionScheduler.purgeDeletedIssues']);

    const afterRetentionPurge = await gql(
      'query ($id: ID!) { issue(id: $id) { id subIssuePosition parent { id } history(first: 1) { edges { node { parentId subIssuePosition changedFields } } } } }',
      { ...scope, variables: { id: concurrentChildId } },
    );
    expectNoGraphQLErrors(afterRetentionPurge);
    expect(afterRetentionPurge.body.data.issue).toEqual({
      id: concurrentChildId,
      subIssuePosition: null,
      parent: null,
      history: {
        edges: [
          {
            node: {
              parentId: null,
              subIssuePosition: null,
              changedFields: expect.arrayContaining([
                'parent',
                'subIssuePosition',
              ]),
            },
          },
        ],
      },
    });
  }, 30_000);
});
