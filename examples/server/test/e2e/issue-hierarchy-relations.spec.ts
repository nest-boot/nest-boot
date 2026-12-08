import { randomUUID } from 'node:crypto';

import request from 'supertest';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
  toCookieHeader,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

/**
 * Selects a workflow state matching the requested lifecycle category.
 * @param states - Available workspace workflow states.
 * @param type - Desired `WorkflowStateType` string.
 * @returns Matching workflow state summary.
 */
function requireStateByType(
  states: readonly { id: string; name: string; type: string }[],
  type: string,
) {
  const match = states.find((state) => state.type === type);
  if (!match) {
    throw new Error(`Missing workflow state of type ${type}`);
  }
  return match;
}

describe('Issue sub-issues hierarchy and typed relations (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceStates } =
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
          state { id type }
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
      state: { id: string; type: string };
    };
  };

  it('manages sub-issue hierarchies, decoupled subIssuePosition ordering, cycle checks, and parent cleanup', async () => {
    const owner = await createAuthenticatedUser('Hierarchy Owner');
    const home = await createWorkspace(owner, 'Hierarchy Home');
    const foreign = await createWorkspace(owner, 'Hierarchy Foreign');
    const scope = { cookies: owner.cookies, workspaceId: home.id };
    const foreignScope = { cookies: owner.cookies, workspaceId: foreign.id };

    const states = await workspaceStates(scope);
    const [foreignState] = await workspaceStates(foreignScope);
    const todoState = requireStateByType(states, 'UNSTARTED');
    const startedState = requireStateByType(states, 'STARTED');
    const doneState = requireStateByType(states, 'COMPLETED');
    const canceledState = requireStateByType(states, 'CANCELED');

    const parent = await createIssue(scope, {
      title: 'Parent epic',
      stateId: todoState.id,
      priority: 1,
    });
    expect(parent.subIssuePosition).toBeNull();

    const child1 = await createIssue(scope, {
      title: 'Child task 1',
      stateId: todoState.id,
      parentId: parent.id,
      priority: 2,
    });
    const child2 = await createIssue(scope, {
      title: 'Child task 2',
      stateId: todoState.id,
      parentId: parent.id,
      priority: 2,
    });
    const child3 = await createIssue(scope, {
      title: 'Child task 3',
      stateId: todoState.id,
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
      stateId: todoState.id,
      parentId: child1.id,
      priority: 3,
    });
    const foreignIssue = await createIssue(foreignScope, {
      title: 'Foreign issue',
      stateId: foreignState.id,
      priority: 0,
    });

    const inspectHierarchy = async () => {
      const res = await gql(
        `query ($parentId: ID!, $childId: ID!) {
          parent: issue(id: $parentId) {
            id
            children(first: 10) {
              edges { node { id title position subIssuePosition state { type } } }
            }
          }
          child: issue(id: $childId) {
            id
            parent { id number state { type } }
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
      state: { type: 'UNSTARTED' },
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

    // Remove child2 and child3 from parent so single-child summary transition checks run cleanly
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

    // State transitions reflect on parent.children state categories
    for (const [nextState, expectedType] of [
      [startedState, 'STARTED'],
      [doneState, 'COMPLETED'],
      [canceledState, 'CANCELED'],
    ] as const) {
      const updated = await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: child1.id, input: { stateId: nextState.id } },
        },
      );
      expectNoGraphQLErrors(updated);
      const afterState = await inspectHierarchy();
      expect(afterState.parent.children.edges).toMatchObject([
        { node: { id: child1.id, state: { type: expectedType } } },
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

    // Self-parent, ancestor cycle, cross-workspace parent, and archived parent are rejected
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
            stateId: todoState.id,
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
              stateId: todoState.id,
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

    // Permanently deleting a parent clears child's parent_id and sub_issue_position while preserving the child
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { deleteIssue(id: $id, permanentlyDelete: true) }',
        { ...scope, variables: { id: child1.id } },
      ),
    );
    const afterPermanentDelete = await gql(
      'query ($id: ID!) { issue(id: $id) { id subIssuePosition parent { id } } }',
      { ...scope, variables: { id: grandchild.id } },
    );
    expectNoGraphQLErrors(afterPermanentDelete);
    expect(afterPermanentDelete.body.data.issue).toEqual({
      id: grandchild.id,
      subIssuePosition: null,
      parent: null,
    });
  });

  it('enforces canonical issue relations, updateIssueRelation transitions, cycle checks, and agent tools', async () => {
    const owner = await createAuthenticatedUser('Relations Owner');
    const home = await createWorkspace(owner, 'Relations Home');
    const scope = { cookies: owner.cookies, workspaceId: home.id };

    const createDupState = await gql(
      'mutation { createWorkflowState(input: { type: DUPLICATE, name: "Duplicate" }) { id type } }',
      scope,
    );
    expectNoGraphQLErrors(createDupState);
    const dupStateId = createDupState.body.data.createWorkflowState
      .id as string;

    const states = await workspaceStates(scope);
    const todoState = requireStateByType(states, 'UNSTARTED');

    const issueA = await createIssue(scope, {
      title: 'Issue A',
      stateId: todoState.id,
      priority: 1,
    });
    const issueB = await createIssue(scope, {
      title: 'Issue B',
      stateId: todoState.id,
      priority: 2,
    });
    const issueC = await createIssue(scope, {
      title: 'Issue C',
      stateId: todoState.id,
      priority: 3,
    });
    const issueD = await createIssue(scope, {
      title: 'Issue D',
      stateId: todoState.id,
      priority: 4,
    });

    const createRelationMutation = `mutation ($input: CreateIssueRelationInput!) {
      createIssueRelation(input: $input) {
        id
        type
        issue { id state { id type } canceledAt }
        relatedIssue { id state { id type } }
      }
    }`;

    const updateRelationMutation = `mutation ($id: ID!, $input: UpdateIssueRelationInput!) {
      updateIssueRelation(id: $id, input: $input) {
        id
        type
        issue { id state { id type } canceledAt }
        relatedIssue { id state { id type } }
      }
    }`;

    // Directed BLOCKS(A, B) stores a single edge (issue: A -> relatedIssue: B)
    const blocksRes = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueA.id,
          relatedIssueId: issueB.id,
          type: 'BLOCKS',
        },
      },
    });
    expectNoGraphQLErrors(blocksRes);
    const abRelationId = blocksRes.body.data.createIssueRelation.id as string;
    expect(blocksRes.body.data.createIssueRelation).toMatchObject({
      type: 'BLOCKS',
      issue: { id: issueA.id },
      relatedIssue: { id: issueB.id },
    });

    // Flipping BLOCKS(A, B) -> BLOCKS(B, A) in-place succeeds without false self-cycle
    const flippedAb = await gql(updateRelationMutation, {
      ...scope,
      variables: {
        id: abRelationId,
        input: {
          issueId: issueB.id,
          relatedIssueId: issueA.id,
          type: 'BLOCKS',
        },
      },
    });
    expectNoGraphQLErrors(flippedAb);
    expect(flippedAb.body.data.updateIssueRelation).toMatchObject({
      id: abRelationId,
      type: 'BLOCKS',
      issue: { id: issueB.id },
      relatedIssue: { id: issueA.id },
    });

    // Flip back to BLOCKS(A, B), add B BLOCKS C, and verify cycle checks on both create and update
    expectNoGraphQLErrors(
      await gql(updateRelationMutation, {
        ...scope,
        variables: {
          id: abRelationId,
          input: {
            issueId: issueA.id,
            relatedIssueId: issueB.id,
            type: 'BLOCKS',
          },
        },
      }),
    );
    expectNoGraphQLErrors(
      await gql(createRelationMutation, {
        ...scope,
        variables: {
          input: {
            issueId: issueB.id,
            relatedIssueId: issueC.id,
            type: 'BLOCKS',
          },
        },
      }),
    );
    for (const cycleInput of [
      { issueId: issueC.id, relatedIssueId: issueA.id, type: 'BLOCKS' },
      { issueId: issueB.id, relatedIssueId: issueA.id, type: 'BLOCKS' },
      { issueId: issueA.id, relatedIssueId: issueA.id, type: 'BLOCKS' },
    ]) {
      const rejected = await gql(createRelationMutation, {
        ...scope,
        variables: { input: cycleInput },
      });
      expect(rejected.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }

    // RELATED symmetric canonicalization (issueA.id < issueD.id because UUIDv7 is monotonic)
    const relAdRes = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueD.id,
          relatedIssueId: issueA.id,
          type: 'RELATED',
        },
      },
    });
    expectNoGraphQLErrors(relAdRes);
    const adRelationId = relAdRes.body.data.createIssueRelation.id as string;
    expect(relAdRes.body.data.createIssueRelation).toMatchObject({
      id: adRelationId,
      type: 'RELATED',
      issue: { id: issueA.id },
      relatedIssue: { id: issueD.id },
    });

    const reverseDupRel = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueA.id,
          relatedIssueId: issueD.id,
          type: 'RELATED',
        },
      },
    });
    expect(reverseDupRel.body.errors?.[0].extensions.code).toBe('CONFLICT');

    // Updating RELATED(A, D) into C BLOCKS A fails due to cycle A -> B -> C -> A
    const cycleUpdate = await gql(updateRelationMutation, {
      ...scope,
      variables: {
        id: adRelationId,
        input: {
          issueId: issueC.id,
          relatedIssueId: issueA.id,
          type: 'BLOCKS',
        },
      },
    });
    expect(cycleUpdate.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');

    // Updating RELATED(A, D) from D's perspective (larger UUID!) into D DUPLICATE A
    // preserves adRelationId, flips canonical source to D, and transitions D -> DUPLICATE
    const dupUpdateRes = await gql(updateRelationMutation, {
      ...scope,
      variables: {
        id: adRelationId,
        input: {
          issueId: issueD.id,
          relatedIssueId: issueA.id,
          type: 'DUPLICATE',
        },
      },
    });
    expectNoGraphQLErrors(dupUpdateRes);
    expect(dupUpdateRes.body.data.updateIssueRelation).toMatchObject({
      id: adRelationId,
      type: 'DUPLICATE',
      issue: {
        id: issueD.id,
        state: { id: dupStateId, type: 'DUPLICATE' },
        canceledAt: expect.any(String),
      },
      relatedIssue: { id: issueA.id },
    });

    const dupInspect = await gql(
      `query ($idD: ID!, $idA: ID!, $blocksFilter: IssueRelationFilter, $dupFilter: IssueRelationFilter) {
        d: issue(id: $idD) {
          state { type }
          canceledAt
          relations(first: 10, filter: $dupFilter) {
            edges { node { id type relatedIssue { id number } } }
          }
        }
        a: issue(id: $idA) {
          relations(first: 10, filter: $blocksFilter) {
            edges { node { id type relatedIssue { id } } }
          }
          inverseRelations(first: 10, filter: $dupFilter) {
            edges { node { id type issue { id } } }
          }
        }
      }`,
      {
        ...scope,
        variables: {
          idD: issueD.id,
          idA: issueA.id,
          blocksFilter: { type: { $eq: 'BLOCKS' } },
          dupFilter: { type: { $eq: 'DUPLICATE' } },
        },
      },
    );
    expectNoGraphQLErrors(dupInspect);
    expect(dupInspect.body.data.d).toMatchObject({
      state: { type: 'DUPLICATE' },
      relations: {
        edges: [
          {
            node: {
              id: adRelationId,
              type: 'DUPLICATE',
              relatedIssue: { id: issueA.id, number: issueA.number },
            },
          },
        ],
      },
    });
    expect(dupInspect.body.data.a.relations.edges).toHaveLength(1);
    expect(dupInspect.body.data.a.inverseRelations.edges).toMatchObject([
      {
        node: {
          id: adRelationId,
          type: 'DUPLICATE',
          issue: { id: issueD.id },
        },
      },
    ]);

    const secondDup = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueD.id,
          relatedIssueId: issueB.id,
          type: 'DUPLICATE',
        },
      },
    });
    expect(secondDup.body.errors?.[0].extensions.code).toBe('CONFLICT');

    const cycleDup = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueA.id,
          relatedIssueId: issueD.id,
          type: 'DUPLICATE',
        },
      },
    });
    expect(cycleDup.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');

    const badRelationFilter = await gql(
      'query ($id: ID!, $badFilter: IssueRelationFilter) { issue(id: $id) { relations(first: 10, filter: $badFilter) { edges { node { id } } } } }',
      {
        ...scope,
        variables: {
          id: issueA.id,
          badFilter: { type: { $eq: 'INVALID' } },
        },
      },
    );
    expect(badRelationFilter.body.errors?.[0].extensions.code).toBe(
      'BAD_USER_INPUT',
    );

    // Reopening a duplicate issue into a non-duplicate state clears its DUPLICATE relation
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: issueD.id, input: { stateId: todoState.id } },
        },
      ),
    );
    const reopenedInspect = await gql(
      'query ($id: ID!) { issue(id: $id) { state { type } canceledAt relations(first: 10, query: "type:DUPLICATE") { edges { node { id } } } } }',
      { ...scope, variables: { id: issueD.id } },
    );
    expectNoGraphQLErrors(reopenedInspect);
    expect(reopenedInspect.body.data.issue).toEqual({
      state: { type: 'UNSTARTED' },
      canceledAt: null,
      relations: { edges: [] },
    });

    // deleteIssueRelation deletes a relation cleanly
    const delRel = await gql(
      'mutation ($id: ID!) { deleteIssueRelation(id: $id) }',
      { ...scope, variables: { id: abRelationId } },
    );
    expectNoGraphQLErrors(delRel);
    expect(delRel.body.data.deleteIssueRelation).toBe(abRelationId);

    // Mastra workspace agent tools exercise sub-issues, moveSubIssue, and relation CRUD
    const runAgentTools = async (
      calls: { name: string; arguments: Record<string, unknown> }[],
    ) => {
      const scriptId = randomUUID();
      await request(ctx.baseUrl)
        .post('/api/agent/chat')
        .set('Cookie', toCookieHeader(owner.cookies))
        .set('x-workspace', home.id)
        .send({
          trigger: 'submit-message',
          messages: [
            {
              id: randomUUID(),
              role: 'user',
              parts: [
                { type: 'text', text: JSON.stringify({ scriptId, calls }) },
              ],
            },
          ],
        })
        .expect(200);
      const run = ctx.workspaceAgentModel.runs.get(scriptId);
      expect(run).toBeDefined();
      expect(run?.outputs).toHaveLength(calls.length);
      return (run?.outputs ?? []).map((output) =>
        typeof output === 'string'
          ? (JSON.parse(output) as Record<string, unknown>)
          : (output as Record<string, unknown>),
      );
    };

    const [createdChild1] = await runAgentTools([
      {
        name: 'createIssue',
        arguments: {
          title: 'Agent sub-issue 1',
          stateId: todoState.id,
          parentId: issueA.id,
          priority: 0,
        },
      },
    ]);
    const [createdChild2] = await runAgentTools([
      {
        name: 'createIssue',
        arguments: {
          title: 'Agent sub-issue 2',
          stateId: todoState.id,
          parentId: issueA.id,
          priority: 0,
        },
      },
    ]);
    const agentChild1Id = createdChild1.id as string;
    const agentChild2Id = createdChild2.id as string;

    const [, parentDetails, listedChildren] = await runAgentTools([
      {
        name: 'moveSubIssue',
        arguments: {
          id: agentChild2Id,
          input: { beforeId: agentChild1Id },
        },
      },
      { name: 'getIssue', arguments: { id: issueA.id } },
      { name: 'listIssues', arguments: { parentId: issueA.id } },
    ]);
    expect(parentDetails).toMatchObject({
      id: issueA.id,
      parentId: null,
    });
    expect(
      (listedChildren.issues as { id: string }[]).map((item) => item.id),
    ).toEqual([agentChild2Id, agentChild1Id]);

    const [createdAgentRel] = await runAgentTools([
      {
        name: 'createIssueRelation',
        arguments: {
          issueId: agentChild1Id,
          relatedIssueId: issueB.id,
          type: 'RELATED',
        },
      },
    ]);
    const agentRelId = createdAgentRel.id as string;

    const [updatedAgentRel, listedAgentRels, deletedAgentRel, clearedChild] =
      await runAgentTools([
        {
          name: 'updateIssueRelation',
          arguments: {
            id: agentRelId,
            input: {
              issueId: issueB.id,
              relatedIssueId: agentChild1Id,
              type: 'BLOCKS',
            },
          },
        },
        { name: 'listIssueRelations', arguments: { issueId: agentChild1Id } },
        { name: 'deleteIssueRelation', arguments: { id: agentRelId } },
        {
          name: 'updateIssue',
          arguments: { id: agentChild1Id, input: { parentId: null } },
        },
      ]);
    expect(updatedAgentRel).toEqual({
      id: agentRelId,
      type: 'BLOCKS',
      issueId: issueB.id,
      relatedIssueId: agentChild1Id,
    });
    expect(listedAgentRels.inverseRelations).toEqual([
      expect.objectContaining({
        id: agentRelId,
        type: 'BLOCKS',
        issueId: issueB.id,
        relatedIssueId: agentChild1Id,
      }),
    ]);
    expect(deletedAgentRel).toEqual({ id: agentRelId });
    expect(clearedChild).toMatchObject({
      id: agentChild1Id,
      parentId: null,
      subIssuePosition: null,
    });
  });
});
