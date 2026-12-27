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

describe('Typed issue relations (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  const createIssue = async (
    scope: { cookies: string[]; workspaceId: string },
    input: Record<string, unknown>,
  ) => {
    const res = await gql(
      `mutation ($input: IssueCreateInput!) {
        issueCreate(input: $input) {
          id
          number
          title
          status { id type }
        }
      }`,
      { ...scope, variables: { input } },
    );
    expectNoGraphQLErrors(res);
    return res.body.data.issueCreate as {
      id: string;
      number: number;
      title: string;
      status: { id: string; type: string };
    };
  };

  it('enforces directed and symmetric issue relations, updateIssueRelation transitions, cycle checks, and workspace isolation', async () => {
    const owner = await createAuthenticatedUser('Relations Owner');
    const home = await createWorkspace(owner, 'Relations Home');
    const foreign = await createWorkspace(owner, 'Relations Foreign');
    const scope = { cookies: owner.cookies, workspaceId: home.id };
    const foreignScope = { cookies: owner.cookies, workspaceId: foreign.id };

    const statuses = await workspaceIssueStatuses(scope);
    const dupStatusId = requireStatusByType(statuses, 'DUPLICATE').id;
    const [foreignStatus] = await workspaceIssueStatuses(foreignScope);
    const todoStatus = requireStatusByType(statuses, 'UNSTARTED');

    const issueA = await createIssue(scope, {
      title: 'Issue A',
      statusId: todoStatus.id,
      priority: 1,
    });
    for (const mutation of [
      `mutation {issueCreate(input:{title:"Orphan",statusId:"${dupStatusId}"}){id}}`,
      `mutation {issueUpdate(id:"${issueA.id}",input:{statusId:"${dupStatusId}"}){id}}`,
    ]) {
      const response = await gql(mutation, scope);
      expect(response.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }
    const issueB = await createIssue(scope, {
      title: 'Issue B',
      statusId: todoStatus.id,
      priority: 2,
    });
    const issueC = await createIssue(scope, {
      title: 'Issue C',
      statusId: todoStatus.id,
      priority: 3,
    });
    const issueD = await createIssue(scope, {
      title: 'Issue D',
      statusId: todoStatus.id,
      priority: 3,
    });
    const foreignIssue = await createIssue(foreignScope, {
      title: 'Foreign Issue',
      statusId: foreignStatus.id,
      priority: 1,
    });

    const createRelationMutation = `mutation ($input: IssueRelationCreateInput!) {
      issueRelationCreate(input: $input) {
        id
        type
        issue { id status { id type } canceledAt }
        relatedIssue { id status { id type } }
      }
    }`;

    const updateRelationMutation = `mutation ($id: ID!, $input: IssueRelationUpdateInput!) {
      issueRelationUpdate(id: $id, input: $input) {
        id
        type
        issue { id status { id type } canceledAt }
        relatedIssue { id status { id type } }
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
    const abRelationId = blocksRes.body.data.issueRelationCreate.id as string;
    expect(blocksRes.body.data.issueRelationCreate).toMatchObject({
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
    expect(flippedAb.body.data.issueRelationUpdate).toMatchObject({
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
    const adRelationId = relAdRes.body.data.issueRelationCreate.id as string;
    expect(relAdRes.body.data.issueRelationCreate).toMatchObject({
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
    expectNoGraphQLErrors(reverseDupRel);
    expect(reverseDupRel.body.data.issueRelationCreate.id).toBe(adRelationId);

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
    expect(dupUpdateRes.body.data.issueRelationUpdate).toMatchObject({
      id: adRelationId,
      type: 'DUPLICATE',
      issue: {
        id: issueD.id,
        status: { id: dupStatusId, type: 'DUPLICATE' },
        canceledAt: expect.any(String),
      },
      relatedIssue: { id: issueA.id },
    });

    const dupInspect = await gql(
      `query ($idD: ID!, $idA: ID!, $blocksFilter: IssueRelationFilter, $dupFilter: IssueRelationFilter) {
        d: issue(id: $idD) {
          status { type }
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
      status: { type: 'DUPLICATE' },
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

    // Reopening a duplicate issue into a non-duplicate status clears its DUPLICATE relation
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: issueD.id, input: { statusId: todoStatus.id } },
        },
      ),
    );
    const reopenedInspect = await gql(
      'query ($id: ID!, $dupFilter: IssueRelationFilter) { issue(id: $id) { status { type } canceledAt relations(first: 10, filter: $dupFilter) { edges { node { id } } } } }',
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
      status: { type: 'UNSTARTED' },
      canceledAt: null,
      relations: { edges: [] },
    });

    // deleteIssueRelation deletes a relation cleanly even after one endpoint is archived
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { issueArchive(id: $id) { id } }', {
        ...scope,
        variables: { id: issueB.id },
      }),
    );
    const delRel = await gql(
      'mutation ($id: ID!) { issueRelationDelete(id: $id) }',
      { ...scope, variables: { id: abRelationId } },
    );
    expectNoGraphQLErrors(delRel);
    expect(delRel.body.data.issueRelationDelete).toBe(abRelationId);
  });
});
