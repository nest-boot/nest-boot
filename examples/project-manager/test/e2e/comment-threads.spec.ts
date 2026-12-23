import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Comment threads (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const {
    createAuthenticatedUser,
    createWorkspace,
    workspaceIssueStatuses,
    createWorkspaceApiKey,
    addWorkspaceMember,
  } = createWorkspaceAuthHelpers(ctx);

  it.each(['issue', 'project'] as const)(
    'limits %s discussions to three levels and preserves other authors’ replies',
    async (kind) => {
      const owner = await createAuthenticatedUser('Thread owner');
      const peer = await createAuthenticatedUser('Thread participant');
      const workspace = await createWorkspace(owner, 'Discussion');
      const foreign = await createWorkspace(peer, 'Other workspace');
      await addWorkspaceMember(owner, workspace.id, peer.email);
      const scope = { cookies: owner.cookies, workspaceId: workspace.id };
      const participant = { cookies: peer.cookies, workspaceId: workspace.id };
      const input =
        kind === 'issue'
          ? {
              title: 'Discuss',
              statusId: (await workspaceIssueStatuses(scope))[0].id,
            }
          : { name: 'Discuss' };
      const type = kind === 'issue' ? 'Issue' : 'Project';
      const createResource = async (other = false) => {
        const result = await gql(
          `mutation ($input: ${type}CreateInput!) {
        resource: ${kind}Create(input: $input) { id }
      }`,
          {
            ...scope,
            variables: {
              input: other
                ? { ...input, [kind === 'issue' ? 'title' : 'name']: 'Other' }
                : input,
            },
          },
        );
        expectNoGraphQLErrors(result);
        return result.body.data.resource.id as string;
      };
      const id = await createResource();
      const otherId = await createResource(true);
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Discussion only',
        permissions: [
          kind === 'issue' ? 'ISSUE_COMMENT__WRITE' : 'PROJECT_COMMENT__WRITE',
        ],
      });
      const restricted = { bearerToken: key.apiKey, workspaceId: workspace.id };
      const posted = await gql(
        `mutation ($id: ID!) {
      created: ${kind}CommentCreate(input: { ${kind}Id: $id, body: "Limited access" }) { id }
    }`,
        { ...restricted, variables: { id: otherId } },
      );
      expectNoGraphQLErrors(posted);
      const variables = { id: posted.body.data.created.id };
      const read = await gql(
        `query ($id: ID!) { comment: ${kind}Comment(id:$id) { body } }`,
        { ...restricted, variables },
      );
      expectNoGraphQLErrors(read);
      expect(read.body.data.comment.body).toBe('Limited access');
      const denied = await gql(
        `query ($id: ID!) { ${kind === 'issue' ? 'project' : 'issue'}Comment(id:$id) { body } }`,
        { ...restricted, variables },
      );
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
      const create = (body: string, parentId?: string, resourceId = id) =>
        gql(
          `mutation ($input: ${type}CommentCreateInput!) {
        created: ${kind}CommentCreate(input: $input) { id hasChildren parent { id hasChildren } }
      }`,
          {
            ...(parentId ? participant : scope),
            variables: { input: { [kind + 'Id']: resourceId, body, parentId } },
          },
        );
      const post = async (body: string, target?: string, parent = target) => {
        const result = await create(body, target);
        expectNoGraphQLErrors(result);
        expect(result.body.data.created).toMatchObject({
          hasChildren: false,
          parent: parent ? { id: parent, hasChildren: true } : null,
        });
        return result.body.data.created.id as string;
      };
      const a = await post('bug one');
      const b = await post('fix one', a);
      const c = await post('test one', b);
      const d = await post('D', c, b);
      const e = await post('E', d, b);
      expect(
        (await create('wrong resource', a, otherId)).body.errors[0].extensions
          .code,
      ).toBe('NOT_FOUND');
      const get = async (commentId: string, workspaceId = workspace.id) => {
        const result = await gql(
          `query ($id: ID!) {
        comment: ${kind}Comment(id: $id) { parent { id } hasChildren children(first: 5) { edges { node { id } } } }
      }`,
          { ...participant, workspaceId, variables: { id: commentId } },
        );
        expectNoGraphQLErrors(result);
        return result.body.data.comment;
      };
      expect(await get(a, foreign.id)).toBeNull();
      expect((await get(b)).children.edges).toEqual(
        [c, d, e].map((child) => ({ node: { id: child } })),
      );
      expect(await get(d)).toMatchObject({
        parent: { id: b },
        hasChildren: false,
      });
      const roots = await gql(
        `query ($id: ID!) { resource: ${kind}(id:$id) { comments(first: 5) { edges { node { id hasChildren } } } } }`,
        { ...scope, variables: { id } },
      );
      expectNoGraphQLErrors(roots);
      expect(roots.body.data.resource.comments.edges).toEqual([
        { node: { id: a, hasChildren: true } },
      ]);
      const root = await post('bug two');
      const middle = await post('fix two', root);
      const leaf = await post('test two', middle);
      await post('unrelated', root);
      const threads = await gql(
        `query ($id: ID!) {
          resource: ${kind}(id: $id) {
            comments(first: 15, query: "bug") {
              edges { node { id
                children(first: 5, query: "fix") {
                  edges { node { id
                    children(first: 3, query: "test") { edges { node { id } } }
                  } }
                }
              } }
            }
          }
        }`,
        { ...scope, variables: { id } },
      );
      expectNoGraphQLErrors(threads);
      const branch = (id: string, ...children: object[]) => ({
        node: { id, ...(children.length && { children: { edges: children } }) },
      });
      expect(threads.body.data.resource.comments.edges).toEqual([
        branch(a, branch(b, branch(c))),
        branch(root, branch(middle, branch(leaf))),
      ]);
      const remove = (commentId: string, as = scope) =>
        gql(`mutation ($id: ID!) { ${kind}CommentDelete(id:$id) }`, {
          ...as,
          variables: { id: commentId },
        });
      expect(
        (await remove(a, participant)).body.errors[0].extensions.code,
      ).toBe('FORBIDDEN');
      expectNoGraphQLErrors(await remove(c, participant));
      expect(await get(d)).toMatchObject({ parent: { id: b } });
      expectNoGraphQLErrors(await remove(a));
      expect(await get(b)).toMatchObject({
        parent: null,
        hasChildren: true,
      });
      await post('F', d);
    },
  );
});
