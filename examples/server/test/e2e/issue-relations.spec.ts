import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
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

describe('Typed issue relations (e2e)', () => {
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
      state: { id: string; type: string };
    };
  };

  it('enforces directed and symmetric issue relations, updateIssueRelation transitions, cycle checks, and workspace isolation', async () => {
    const owner = await createAuthenticatedUser('Relations Owner');
    const home = await createWorkspace(owner, 'Relations Home');
    const foreign = await createWorkspace(owner, 'Relations Foreign');
    const scope = { cookies: owner.cookies, workspaceId: home.id };
    const foreignScope = { cookies: owner.cookies, workspaceId: foreign.id };

    const createDupState = await gql(
      'mutation { createWorkflowState(input: { type: DUPLICATE, name: "Duplicate" }) { id type } }',
      scope,
    );
    expectNoGraphQLErrors(createDupState);
    const dupStateId = createDupState.body.data.createWorkflowState
      .id as string;

    const states = await workspaceStates(scope);
    const [foreignState] = await workspaceStates(foreignScope);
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
    const foreignIssue = await createIssue(foreignScope, {
      title: 'Foreign Issue',
      stateId: foreignState.id,
      priority: 1,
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

    // Cross-workspace relation is rejected
    const crossWorkspace = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueA.id,
          relatedIssueId: foreignIssue.id,
          type: 'BLOCKS',
        },
      },
    });
    expect(crossWorkspace.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');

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
      'query ($id: ID!, $dupFilter: IssueRelationFilter) { issue(id: $id) { state { type } canceledAt relations(first: 10, filter: $dupFilter) { edges { node { id } } } } }',
      {
        ...scope,
        variables: {
          id: issueD.id,
          dupFilter: { type: { $eq: 'DUPLICATE' } },
        },
      },
    );
    expectNoGraphQLErrors(reopenedInspect);
    expect(reopenedInspect.body.data.issue).toEqual({
      state: { type: 'UNSTARTED' },
      canceledAt: null,
      relations: { edges: [] },
    });

    // deleteIssueRelation deletes a relation cleanly even after one endpoint is archived
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { archiveIssue(id: $id) { id } }', {
        ...scope,
        variables: { id: issueB.id },
      }),
    );
    const delRel = await gql(
      'mutation ($id: ID!) { deleteIssueRelation(id: $id) }',
      { ...scope, variables: { id: abRelationId } },
    );
    expectNoGraphQLErrors(delRel);
    expect(delRel.body.data.deleteIssueRelation).toBe(abRelationId);
  });
});
