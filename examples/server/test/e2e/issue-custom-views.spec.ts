import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Issue custom views (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);

  it('applies an Issue view to root lists and counts with the same cost and business validation as explicit filters', async () => {
    const owner = await createAuthenticatedUser('Issue views');
    const home = await createWorkspace(owner, 'Issue views');
    const scope = { workspaceId: home.id, cookies: owner.cookies };
    const save = async (definition: Record<string, unknown>) => {
      const result = await gql(
        'mutation($input: CreateWorkspaceCustomViewInput!) { createWorkspaceCustomView(input: $input) { id } }',
        {
          ...scope,
          variables: {
            input: { resourceType: 'ISSUE', name: 'Saved', definition },
          },
        },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.createWorkspaceCustomView.id as string;
    };
    const savedFilter = { priority: { $in: [1, 2] } };
    const requestFilter = { priority: { $gt: 0 } };
    const viewId = await save({
      query: 'priority:1 OR priority:2',
      filter: savedFilter,
    });
    const saved = await gql(
      'query ($id: ID!, $filter: IssueFilter!) { issues(first: 3, customViewId: $id, query: "priority:2", filter: $filter) { edges { node { id } } } issuesCount(customViewId: $id, query: "priority:2", filter: $filter) { count } }',
      { ...scope, variables: { id: viewId, filter: requestFilter } },
    );
    expectNoGraphQLErrors(saved);
    const direct = await gql(
      'query ($filter: IssueFilter!) { issues(first: 3, query: "(priority:1 OR priority:2) AND priority:2", filter: $filter) { edges { node { id } } } issuesCount(query: "(priority:1 OR priority:2) AND priority:2", filter: $filter) { count } }',
      {
        ...scope,
        variables: { filter: { $and: [savedFilter, requestFilter] } },
      },
    );
    expectNoGraphQLErrors(direct);
    expect(saved.body.data).toEqual(direct.body.data);
    expect(saved.body.extensions.cost.requestedQueryCost).toBe(
      direct.body.extensions.cost.requestedQueryCost,
    );
    expect(saved.body.extensions.cost.actualQueryCost).toBe(
      direct.body.extensions.cost.actualQueryCost,
    );
    const invalid = await save({ filter: { priority: 2147483648 } });
    const rejected = await gql(
      'query ($id: ID!) { issuesCount(customViewId: $id) { count } }',
      { ...scope, variables: { id: invalid } },
    );
    expect(rejected.body.errors?.[0].extensions.code).toBe('BAD_USER_INPUT');
  });
});
