import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Custom fields in history (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  it.each(['Issue', 'Project'] as const)(
    'reads %s snapshot values using current keys, definition IDs and read permissions',
    async (type) => {
      const user = await createAuthenticatedUser('History reader');
      const workspace = await createWorkspace(user, `${type} snapshots`);
      const scope = { workspaceId: workspace.id, cookies: user.cookies };
      const field = type === 'Issue' ? 'issue' : 'project';
      const execute = async (
        query: string,
        variables: Record<string, unknown> = {},
      ) => {
        const response = await ctx.gql(query, { ...scope, variables });
        expectNoGraphQLErrors(response);
        return response.body.data;
      };
      const input =
        type === 'Issue'
          ? {
              title: 'Issue',
              priority: 0,
              statusId: (await workspaceIssueStatuses(scope))[0].id,
            }
          : { name: 'Project' };
      const created = await execute(
        `mutation($input: ${type}CreateInput!) {
          ${field}Create(input: $input) { id }
        }`,
        { input },
      );
      const id = created[`${field}Create`].id as string;
      const define = async (key: string) => {
        const data = await execute(
          `mutation($input: CustomFieldDefinitionCreateInput!) {
            customFieldDefinitionCreate(input: $input) { id }
          }`,
          {
            input: {
              ownerType: type.toUpperCase(),
              key,
              name: 'Points',
              type: 'INTEGER',
            },
          },
        );
        return data.customFieldDefinitionCreate.id as string;
      };
      const definitionId = await define('estimate');
      for (const value of ['0', '5']) {
        await execute(
          `mutation($id: ID!, $input: ${type}UpdateInput!) {
            ${field}Update(id: $id, input: $input) { id }
          }`,
          { id, input: { customFields: [{ definitionId, value }] } },
        );
      }
      const read = async () => {
        const data = await execute(
          `query($id: ID!) {
            ${field}(id: $id) {
              history(first: 3) {
                edges {
                  node {
                    customField(key: "points") { definitionId key jsonValue }
                    customFields(keys: ["points", "estimate", "points"]) { jsonValue }
                  }
                }
              }
            }
          }`,
          { id },
        );
        return data[field].history.edges;
      };
      const updateDefinition = (changes: Record<string, unknown>) =>
        execute(
          `mutation($input: CustomFieldDefinitionUpdateInput!) {
            customFieldDefinitionUpdate(input: $input) { id }
          }`,
          { input: { id: definitionId, ...changes } },
        );
      await updateDefinition({ key: 'points' });
      const expected = (fieldId: string, jsonValue: number | null) => ({
        node: {
          customField: { definitionId: fieldId, key: 'points', jsonValue },
          customFields: [{ jsonValue }, null, { jsonValue }],
        },
      });
      expect(await read()).toEqual(
        [5, 0, null].map((v) => expected(definitionId, v)),
      );
      const hidden = {
        node: { customField: null, customFields: [null, null, null] },
      };
      await updateDefinition({ readRoles: [], writeRoles: [] });
      expect(await read()).toEqual([hidden, hidden, hidden]);
      await updateDefinition({ readRoles: null, writeRoles: null });
      await execute(
        'mutation($id: ID!) { customFieldDefinitionDelete(id: $id) }',
        { id: definitionId },
      );
      expect(await read()).toEqual([hidden, hidden, hidden]);
      const replacement = await define('points');
      expect(replacement).not.toBe(definitionId);
      const empty = expected(replacement, null);
      expect(await read()).toEqual([empty, empty, empty]);
    },
  );
});
