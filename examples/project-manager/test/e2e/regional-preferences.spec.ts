import request from 'supertest';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Regional preferences (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);

  it('defaults to UTC and en, updates user and workspace independently, and validates writes', async () => {
    const owner = await createAuthenticatedUser('Regional preferences');
    const workspace = await createWorkspace(owner, 'Regional preferences');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const prefs = '{ timezone language }';
    const read = `query { currentUser ${prefs} currentWorkspace ${prefs} }`;
    const defaults = await gql(read, scope);
    expectNoGraphQLErrors(defaults);
    expect(defaults.body.data).toEqual({
      currentUser: { timezone: 'UTC', language: 'en' },
      currentWorkspace: { timezone: 'UTC', language: 'en' },
    });

    const userUpdate =
      'mutation ($input: CurrentUserUpdateInput!) { currentUserUpdate(input: $input) }';
    const workspaceUpdate =
      'mutation ($id: ID!, $input: WorkspaceUpdateInput!) { workspaceUpdate(id: $id, input: $input) { id } }';
    const user = await gql(userUpdate, {
      ...scope,
      variables: { input: { timezone: 'Asia/Singapore', language: ' JA ' } },
    });
    expectNoGraphQLErrors(user);
    expect(user.body.data.currentUserUpdate).toBe(true);
    const updated = await gql(workspaceUpdate, {
      ...scope,
      variables: {
        id: workspace.id,
        input: { timezone: 'America/Los_Angeles', language: 'zh' },
      },
    });
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.workspaceUpdate.id).toBe(workspace.id);

    const invalidUser = await gql(userUpdate, {
      ...scope,
      variables: { input: { language: 'xx' } },
    });
    expect(invalidUser.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    const invalidWorkspace = await gql(workspaceUpdate, {
      ...scope,
      variables: { id: workspace.id, input: { timezone: '+08:00' } },
    });
    expect(invalidWorkspace.body.errors[0].extensions.code).toBe(
      'BAD_USER_INPUT',
    );
    await request(ctx.baseUrl)
      .post('/api/auth/update-user')
      .set('Cookie', owner.cookies)
      .send({ language: 'en-US' })
      .expect(400);

    const saved = await gql(read, scope);
    expectNoGraphQLErrors(saved);
    expect(saved.body.data).toEqual({
      currentUser: { timezone: 'Asia/Singapore', language: 'ja' },
      currentWorkspace: { timezone: 'America/Los_Angeles', language: 'zh' },
    });
  });
});
