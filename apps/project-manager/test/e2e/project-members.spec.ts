import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Project membership (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const {
    createAuthenticatedUser,
    createWorkspace,
    addWorkspaceMember,
    createWorkspaceApiKey,
  } = createWorkspaceAuthHelpers(ctx);

  const fields =
    'id leader { id } members(first: 10) { edges { node { id } } }';
  const create = `mutation ($input: ProjectCreateInput!) { projectCreate(input: $input) { ${fields} } }`;
  const update = `mutation ($id: ID!, $input: ProjectUpdateInput!) { projectUpdate(id: $id, input: $input) { ${fields} } }`;

  it('keeps the leader in the project and only changes the requested memberships', async () => {
    const owner = await createAuthenticatedUser('Project owner');
    const workspace = await createWorkspace(owner, 'People');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const first = await addWorkspaceMember(
      owner,
      workspace.id,
      (await createAuthenticatedUser('First')).email,
    );
    const second = await addWorkspaceMember(
      owner,
      workspace.id,
      (await createAuthenticatedUser('Second')).email,
    );
    const created = await ctx.gql(create, {
      ...scope,
      variables: {
        input: {
          name: 'Launch',
          leaderId: first.id,
          memberIdsToAdd: [second.id, second.id],
        },
      },
    });
    expectNoGraphQLErrors(created);
    const { id, leader, members } = created.body.data.projectCreate;
    expect(leader).toEqual({ id: first.id });
    expect(members.edges).toHaveLength(2);
    const change = (input: object) =>
      ctx.gql(update, { ...scope, variables: { id, input } });
    for (const input of [
      { memberIdsToRemove: [first.id] },
      { memberIdsToAdd: [second.id], memberIdsToRemove: [second.id] },
      { leaderId: second.id, memberIdsToRemove: [second.id] },
    ]) {
      expect((await change(input)).body.errors).toBeDefined();
    }
    const moved = await change({
      leaderId: second.id,
      memberIdsToAdd: [second.id],
    });
    expectNoGraphQLErrors(moved);
    expect(moved.body.data.projectUpdate.members.edges).toHaveLength(2);
    const history = await ctx.gql(
      `query ($id: ID!) {
      project(id: $id) {
        members(first:1) {pageInfo {hasNextPage}}
        history(first: 5) {edges {node {leader { id } changedFields}}}
      }
    }`,
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(history);
    expect(history.body.data.project.members.pageInfo.hasNextPage).toBe(true);
    expect(history.body.data.project.history.edges).toMatchObject([
      { node: { leader: { id: second.id }, changedFields: ['leader'] } },
      { node: { leader: { id: first.id } } },
    ]);
    const cleared = await change({ leaderId: null });
    expectNoGraphQLErrors(cleared);
    expect(cleared.body.data.projectUpdate.leader).toBeNull();
    expect(cleared.body.data.projectUpdate.members.edges).toHaveLength(2);
    for (let i = 0; i < 2; i++) {
      const removed = await change({ memberIdsToRemove: [second.id] });
      expectNoGraphQLErrors(removed);
      expect(removed.body.data.projectUpdate.members.edges).toEqual([
        { node: { id: first.id } },
      ]);
    }
  });

  it('rejects foreign members and requires member access independently of project grants', async () => {
    const owner = await createAuthenticatedUser('Project admin');
    const workspace = await createWorkspace(owner, 'Local');
    const other = await createWorkspace(owner, 'Other');
    const outside = await addWorkspaceMember(
      owner,
      other.id,
      (await createAuthenticatedUser('Elsewhere')).email,
    );
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    for (const input of [
      { leaderId: outside.id },
      { memberIdsToAdd: [outside.id] },
    ]) {
      const rejected = await ctx.gql(create, {
        ...scope,
        variables: { input: { name: 'Invalid', ...input } },
      });
      expect(rejected.body.errors).toBeDefined();
    }
    const created = await ctx.gql(create, {
      ...scope,
      variables: { input: { name: 'Local' } },
    });
    expectNoGraphQLErrors(created);
    const { id, members } = created.body.data.projectCreate;
    expect(members.edges).toEqual([]);
    const manager = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Project only',
      permissions: ['PROJECT__MANAGE'],
    });
    const auth = {
      workspaceId: workspace.id,
      bearerToken: manager.apiKey,
      variables: { id },
    };
    const denied = await ctx.gql(
      'query ($id: ID!) { project(id:$id) {members(first:1){edges {node {id}}}}}',
      auth,
    );
    expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    const write = await ctx.gql(
      'mutation ($id: ID!) { projectUpdate(id:$id,input:{leaderId:null}) {id}}',
      auth,
    );
    expect(write.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
  });
});
