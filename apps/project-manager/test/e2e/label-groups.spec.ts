import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Workspace label groups', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace, workspaceIssueStatuses } =
    createWorkspaceAuthHelpers(ctx);

  it('creates the single-select Type group and its issue labels in each new workspace', async () => {
    const owner = await createAuthenticatedUser('Type labels');
    const readTypes = async (name: string) => {
      const workspace = await createWorkspace(owner, name);
      const result = await gql(
        `query {
          issueLabels(first: 1, filter: { name: "Type" }, activeOnly: true) {
            edges { node {
              id isGroup groupType
              children(first: 10, activeOnly: true) { edges { node { name color } } }
            } }
          }
        }`,
        { cookies: owner.cookies, workspaceId: workspace.id },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.issueLabels.edges[0].node;
    };

    const group = await readTypes('First');
    expect(group).toMatchObject({ isGroup: true, groupType: 'SINGLE_SELECT' });
    expect(group.children.edges).toEqual([
      { node: { name: 'Bug', color: '#EB5657' } },
      { node: { name: 'Feature', color: '#5E69D1' } },
      { node: { name: 'Improvement', color: '#F1CA4B' } },
    ]);
    const other = await readTypes('Second');
    expect(other.id).not.toBe(group.id);
    expect(other.children).toEqual(group.children);
  });

  it.each(['issue', 'project'])(
    'enforces the %s catalog and selection rules',
    async (kind) => {
      const type = kind === 'issue' ? 'Issue' : 'Project';
      const user = await createAuthenticatedUser(type + ' groups');
      const workspace = await createWorkspace(user, type + ' catalog');
      const scope = { cookies: user.cookies, workspaceId: workspace.id };
      const foreign = await createWorkspace(user, 'Foreign ' + type);
      const query = async (
        doc: string,
        variables: Record<string, unknown> = {},
      ) => {
        const result = await gql(doc, { ...scope, variables });
        expectNoGraphQLErrors(result);
        return result.body.data.result;
      };
      const invalid = async (
        doc: string,
        variables: Record<string, unknown> = {},
      ) => {
        const result = await gql(doc, { ...scope, variables });
        expect(result.body.errors?.[0]?.extensions.code).toMatch(
          /BAD_REQUEST|CONFLICT|NOT_FOUND/,
        );
      };
      const fields = 'id isGroup groupType color retiredAt parent{id}';
      const create = `mutation($input:${type}LabelCreateInput!){result:${kind}LabelCreate(input:$input){${fields}}}`;
      const update = `mutation($id:ID!,$input:${type}LabelUpdateInput!){result:${kind}LabelUpdate(id:$id,input:$input){${fields}}}`;
      const get = `query($id:ID!){result:${kind}Label(id:$id){${fields} children(first:20){edges{node{id color retiredAt}}}}}`;
      const group = await query(create, { input: { name: 'Platform' } });
      expect(group).toMatchObject({
        isGroup: false,
        groupType: null,
        color: '#4EA7FC',
      });
      const id = group.id;
      expect(
        await query(update, { id, input: { isGroup: true } }),
      ).toMatchObject({ groupType: 'SINGLE_SELECT' });
      expect(
        await query(update, { id, input: { isGroup: false } }),
      ).toMatchObject({ groupType: null });
      await query(update, { id, input: { isGroup: true } });
      const child = await query(create, {
        input: { name: 'Web', parentId: id },
      });
      const sibling = await query(create, {
        input: { name: 'Mobile', color: '#abcdef', parentId: id },
      });
      await invalid(create, { input: { name: 'web' } });
      await invalid(create, {
        input: { name: 'Nested', parentId: id, isGroup: true },
      });
      await invalid(create, { input: { name: 'Invalid', parentId: child.id } });
      await invalid(update, { id: child.id, input: { isGroup: true } });
      await invalid(update, { id, input: { isGroup: false } });
      const cross = await gql(create, {
        cookies: user.cookies,
        workspaceId: foreign.id,
        variables: { input: { name: 'Foreign', parentId: id } },
      });
      expect(cross.body.errors).toBeDefined();
      await query(update, { id, input: { color: '#135790' } });
      expect((await query(get, { id })).children.edges).toEqual(
        expect.arrayContaining([
          { node: { id: child.id, color: '#135790', retiredAt: null } },
          { node: { id: sibling.id, color: '#abcdef', retiredAt: null } },
        ]),
      );
      const input =
        kind === 'issue'
          ? {
              title: 'Test',
              statusId: (await workspaceIssueStatuses(scope))[0].id,
            }
          : { name: 'Test' };
      const item = await query(
        `mutation($input:${type}CreateInput!){result:${kind}Create(input:$input){id}}`,
        { input },
      );
      const assign = `mutation($id:ID!,$ids:[ID!]!){result:${kind}Update(id:$id,input:{labelIdsToAdd:$ids}){labels(first:10){edges{node{id}}}}}`;
      await invalid(assign, { id: item.id, ids: [id] });
      await invalid(assign, { id: item.id, ids: [child.id, sibling.id] });
      await query(assign, { id: item.id, ids: [child.id] });
      expect(
        (await query(assign, { id: item.id, ids: [sibling.id] })).labels.edges,
      ).toEqual([{ node: { id: sibling.id } }]);
      const filtered = await query(
        `query($filter:${type}Filter){result:${kind}s(first:10,filter:$filter){edges{node{id}}}}`,
        { filter: { label_group_id: id } },
      );
      expect(filtered.edges).toEqual([{ node: { id: item.id } }]);
      await query(update, { id, input: { groupType: 'MULTI_SELECT' } });
      expect(
        (await query(assign, { id: item.id, ids: [child.id] })).labels.edges,
      ).toHaveLength(2);
      await invalid(update, { id, input: { groupType: null } });
      await query(`mutation($id:ID!){result:${kind}LabelRetire(id:$id){id}}`, {
        id,
      });
      expect((await query(get, { id: child.id })).retiredAt).toBeTruthy();
      expect(
        (
          await query(
            `query($filter:${type}LabelFilter){result:${kind}Labels(first:10,activeOnly:true,filter:$filter){edges{node{id}}}}`,
            { filter: { name: { $in: ['Platform', 'Web', 'Mobile'] } } },
          )
        ).edges,
      ).toEqual([]);
      await invalid(assign, { id: item.id, ids: [child.id] });
      await invalid(update, { id: child.id, input: { retiredAt: null } });
      await query(`mutation($id:ID!){result:${kind}LabelRestore(id:$id){id}}`, {
        id,
      });
      await query(`mutation($id:ID!){result:${kind}LabelDissolve(id:$id)}`, {
        id,
      });
      expect(await query(get, { id: child.id })).toMatchObject({
        parent: null,
        retiredAt: null,
      });
      await invalid(update, { id: child.id, input: { isGroup: true } });
      const batch = await query(create, {
        input: {
          name: 'Platforms',
          isGroup: true,
          childIds: [child.id, sibling.id],
        },
      });
      const move = `mutation($ids:[ID!]!,$parent:ID){result:${kind}LabelsMove(ids:$ids,parentId:$parent)}`;
      await invalid(move, { ids: [batch.id], parent: null });
      await invalid(move, { ids: [child.id, child.id], parent: null });
      await query(move, { ids: [child.id], parent: null });
      expect((await query(get, { id: child.id })).parent).toBeNull();
      await query(update, { id: batch.id, input: { groupType: null } });
      await invalid(move, { ids: [child.id], parent: batch.id });
      await query(update, {
        id: batch.id,
        input: { groupType: 'MULTI_SELECT' },
      });
      await query(move, { ids: [child.id], parent: batch.id });
      expect(batch.groupType).toBe('MULTI_SELECT');
      await query(`mutation($id:ID!){result:${kind}LabelDelete(id:$id)}`, {
        id: batch.id,
      });
      expect(await query(get, { id: child.id })).toBeNull();
    },
  );
});
