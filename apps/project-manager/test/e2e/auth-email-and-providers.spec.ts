import request from 'supertest';

import {
  collectRawSetCookies,
  collectSetCookies,
  createPostgresE2eContext,
  expectNoGraphQLErrors,
  toCookieHeader,
  uniqueEmail,
  waitForEmailUrl,
} from '../postgres-server.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

describe('Authentication email and providers (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { signUpWithEmail, signInWithEmail, verifyEmail } =
    createWorkspaceAuthHelpers(ctx);

  it('exposes the password policy without authentication', async () => {
    const result = await gql(
      'query { passwordPolicy { minLength maxLength } }',
    );
    expectNoGraphQLErrors(result);
    expect(result.body.data.passwordPolicy).toEqual({
      minLength: 8,
      maxLength: 128,
    });
  });

  it('exposes only social providers enabled by the server', async () => {
    const result = await gql(/* GraphQL */ `
      query {
        authEmailPasswordEnabled
        socialProviders {
          id
          name
        }
      }
    `);

    expectNoGraphQLErrors(result);
    expect(result.body.data.authEmailPasswordEnabled).toBe(true);
    expect(result.body.data.socialProviders).toEqual([
      { id: 'github', name: 'GitHub' },
      { id: 'google', name: 'Google' },
      { id: 'gitlab', name: 'GitLab' },
      { id: 'facebook', name: 'Facebook' },
    ]);
  });

  it.each([
    ['github', 'https://github.com', 'read:user'],
    ['google', 'https://accounts.google.com', 'openid'],
    ['gitlab', 'https://gitlab.example.org', 'read_user'],
    ['facebook', 'https://www.facebook.com', 'public_profile'],
  ])(
    'starts native %s login with the expected callback',
    async (provider, origin, scope) => {
      const socialSignIn = await gql(
        /* GraphQL */ `
          mutation AuthSocialSignIn($input: AuthSocialSignInInput!) {
            authSocialSignIn(input: $input) {
              redirect
              url
              token
              user {
                id
              }
            }
          }
        `,
        {
          variables: {
            input: {
              provider,
              callbackURL: 'http://127.0.0.1/user/workspaces',
              errorCallbackURL: 'http://127.0.0.1/auth/login',
            },
          },
        },
      );

      expectNoGraphQLErrors(socialSignIn);
      expect(socialSignIn.body.data.authSocialSignIn).toMatchObject({
        redirect: false,
        token: null,
        user: null,
      });
      const url = new URL(socialSignIn.body.data.authSocialSignIn.url);
      expect(url.origin).toBe(origin);
      expect(url.searchParams.get('scope')?.split(' ')).toContain(scope);
      expect(url.searchParams.get('client_id')).toBe(`${provider}-client-id`);
      expect(url.searchParams.get('redirect_uri')).toBe(
        `${ctx.baseUrl}/api/auth/callback/${provider}`,
      );
      expect(url.searchParams.get('state')).toBeTruthy();
      expect(collectRawSetCookies(socialSignIn).length).toBeGreaterThan(0);
    },
  );

  it('authenticates users with real email and password sessions', async () => {
    const email = uniqueEmail('alice');
    const password = 'correct-horse-battery-staple';

    const registered = await signUpWithEmail({
      name: 'Alice',
      email,
      password,
    });

    expect(registered.status).toBe(200);
    expect(registered.body.user).toMatchObject({
      name: 'Alice',
      email,
    });
    expect(collectSetCookies(registered)).toEqual([]);

    const [credentialAccount] = await ctx.migrationOrm.em
      .getConnection()
      .execute<
        { account_id: string; provider_id: string }[]
      >('select account_id, provider_id from account where user_id = ?', [registered.body.user.id]);
    expect(credentialAccount).toEqual({
      account_id: String(registered.body.user.id),
      provider_id: 'credential',
    });

    const rejectedLogin = await signInWithEmail({
      email,
      password: 'wrong-password',
    });

    expect(rejectedLogin.status).toBe(401);

    const rejectedUnverifiedLogin = await signInWithEmail({
      email,
      password,
    });

    expect(rejectedUnverifiedLogin.status).toBe(403);

    await verifyEmail(email);

    const loggedIn = await signInWithEmail({
      email,
      password,
    });
    const sessionCookies = collectSetCookies(loggedIn);

    expect(loggedIn.status).toBe(200);
    expect(loggedIn.body.user).toMatchObject({
      name: 'Alice',
      email,
    });
    expect(sessionCookies.length).toBeGreaterThan(0);

    const rejectedCurrentUser = await gql(/* GraphQL */ `
      query {
        currentUser {
          id
        }
      }
    `);

    expectNoGraphQLErrors(rejectedCurrentUser);
    expect(rejectedCurrentUser.body.data.currentUser).toBeNull();

    const currentUser = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
            name
            email
          }
        }
      `,
      { cookies: sessionCookies },
    );

    expectNoGraphQLErrors(currentUser);
    expect(currentUser.body.data.currentUser).toMatchObject({
      name: 'Alice',
      email,
    });

    const passwordResetRequested = await request(ctx.baseUrl)
      .post('/api/auth/request-password-reset')
      .send({
        email,
        redirectTo: `${ctx.baseUrl}/auth/reset-password`,
      });

    expect(passwordResetRequested.status).toBe(200);
    const passwordResetUrl = new URL(
      await waitForEmailUrl(email, 'Reset your password'),
    );
    const passwordResetToken = passwordResetUrl.pathname.split('/').at(-1);

    expect(passwordResetToken).toBeTypeOf('string');

    const passwordResetCallback = await request(ctx.baseUrl).get(
      `${passwordResetUrl.pathname}${passwordResetUrl.search}`,
    );

    expect(passwordResetCallback.status).toBe(302);
    expect(passwordResetCallback.headers.location).toContain(
      '/auth/reset-password?token=',
    );

    const newPassword = 'updated-correct-horse-battery-staple';
    const passwordReset = await request(ctx.baseUrl)
      .post('/api/auth/reset-password')
      .send({
        newPassword,
        token: passwordResetToken,
      });

    expect(passwordReset.status).toBe(200);
    expect(passwordReset.body).toEqual({ status: true });
    expect((await signInWithEmail({ email, password })).status).toBe(401);
    expect(
      (await signInWithEmail({ email, password: newPassword })).status,
    ).toBe(200);
  });

  it('rejects registration user relations before creating an account', async () => {
    const email = uniqueEmail('graphql-signup-relations');
    const response = await gql(
      'mutation($input: AuthSignUpInput!) { authSignUp(input: $input) { user { accounts(first: 1) { edges { node { id } } } } } }',
      {
        variables: {
          input: {
            email,
            name: 'Rejected Selection',
            password: 'correct-horse-battery-staple',
          },
        },
      },
    );
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            'Cannot query field "user" on type "AuthSignUpPayload"',
          ),
        }),
      ]),
    );
    expect(
      await ctx.migrationOrm.em
        .getConnection()
        .execute('select id from "user" where email = ?', [email]),
    ).toEqual([]);
  });

  it('supports email authentication through GraphQL with cookie sessions', async () => {
    const email = uniqueEmail('graphql-auth');
    const password = 'correct-horse-battery-staple';
    const registered = await gql(
      /* GraphQL */ `
        mutation AuthSignUp($input: AuthSignUpInput!) {
          authSignUp(input: $input) {
            id
            token
          }
        }
      `,
      {
        variables: {
          input: { email, name: 'GraphQL User', password },
        },
      },
    );

    expectNoGraphQLErrors(registered);
    expect(registered.body.data.authSignUp).toEqual({
      id: expect.any(String),
      token: null,
    });
    const registeredUsers = await ctx.migrationOrm.em
      .getConnection()
      .execute('select id, name, email from "user" where email = ?', [email]);
    expect(registeredUsers).toEqual([
      { id: registered.body.data.authSignUp.id, name: 'GraphQL User', email },
    ]);
    const unauthenticated = await gql('query { currentUser { id } }', {
      cookies: collectSetCookies(registered),
    });
    expectNoGraphQLErrors(unauthenticated);
    expect(unauthenticated.body.data.currentUser).toBeNull();
    await verifyEmail(email);

    const loggedIn = await gql(
      /* GraphQL */ `
        mutation AuthSignIn($input: AuthSignInInput!) {
          authSignIn(input: $input) {
            token
            user {
              id
              email
              roles
              accounts(first: 20) {
                edges {
                  node {
                    id
                    providerId
                    scopes
                  }
                }
              }
              sessions(first: 1) {
                edges {
                  node {
                    id
                    current
                  }
                }
              }
              workspaces(first: 1) {
                edges {
                  node {
                    id
                  }
                }
              }
            }
          }
        }
      `,
      { variables: { input: { email, password, rememberMe: false } } },
    );
    const cookies = collectSetCookies(loggedIn);
    const sessionCookie = collectRawSetCookies(loggedIn).find((cookie) =>
      cookie.includes('session_token='),
    );

    expectNoGraphQLErrors(loggedIn);
    expect(loggedIn.body.data.authSignIn.user.email).toBe(email);
    expect(loggedIn.body.data.authSignIn.user.roles).toEqual(['USER']);
    expect(
      loggedIn.body.data.authSignIn.user.sessions.edges[0].node.current,
    ).toBe(true);
    expect(
      loggedIn.body.data.authSignIn.user.accounts.edges[0].node.providerId,
    ).toBe('credential');
    expect(cookies.length).toBeGreaterThan(0);
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).not.toMatch(/(?:max-age|expires)=/iu);

    const otherLogin = await signInWithEmail({ email, password });
    const otherCookies = collectSetCookies(otherLogin);
    const listedSessions = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                  ipAddress
                  userAgent
                  createdAt
                  expiresAt
                }
              }
            }
          }
        }
      `,
      { cookies },
    );

    expectNoGraphQLErrors(listedSessions);
    expect(
      listedSessions.body.data.currentUser.sessions.edges.map(
        ({ node }: any) => node,
      ),
    ).toHaveLength(2);
    expect(
      listedSessions.body.data.currentUser.sessions.edges
        .map(({ node }: any) => node)
        .filter((session: { current: boolean }) => session.current),
    ).toHaveLength(1);
    const otherSession = listedSessions.body.data.currentUser.sessions.edges
      .map(({ node }: any) => node)
      .find((session: { current: boolean }) => !session.current);
    expect(otherSession?.id).toBeTypeOf('string');
    expect(otherSession).not.toHaveProperty('token');

    const revokedSession = await gql(
      /* GraphQL */ `
        mutation CurrentUserSessionRevoke($sessionId: ID!) {
          currentUserSessionRevoke(id: $sessionId)
        }
      `,
      {
        cookies,
        variables: { sessionId: otherSession.id },
      },
    );

    expectNoGraphQLErrors(revokedSession);
    expect(revokedSession.body.data.currentUserSessionRevoke).toBe(true);
    const revokedIdentity = await gql('query { currentUser { id } }', {
      cookies: otherCookies,
    });
    expectNoGraphQLErrors(revokedIdentity);
    expect(revokedIdentity.body.data.currentUser).toBeNull();

    const changedPassword = 'graphql-changed-password';
    const passwordChanged = await gql(
      /* GraphQL */ `
        mutation CurrentUserPasswordChange(
          $input: CurrentUserPasswordChangeInput!
        ) {
          currentUserPasswordChange(input: $input) {
            token
          }
        }
      `,
      {
        cookies,
        variables: {
          input: {
            currentPassword: password,
            newPassword: changedPassword,
            revokeOtherSessions: true,
          },
        },
      },
    );
    const replacementCookies = collectSetCookies(passwordChanged);

    expectNoGraphQLErrors(passwordChanged);
    expect(
      passwordChanged.body.data.currentUserPasswordChange.token,
    ).toBeTypeOf('string');
    expect(replacementCookies.length).toBeGreaterThan(0);
    expect((await signInWithEmail({ email, password })).status).toBe(401);
    expect(
      (await signInWithEmail({ email, password: changedPassword })).status,
    ).toBe(200);

    const passwordResetRequested = await gql(
      /* GraphQL */ `
        mutation AuthPasswordResetRequest(
          $input: AuthPasswordResetRequestInput!
        ) {
          authPasswordResetRequest(input: $input) {
            status
          }
        }
      `,
      {
        variables: {
          input: {
            email,
            redirectTo: `${ctx.baseUrl}/auth/reset-password`,
          },
        },
      },
    );

    expectNoGraphQLErrors(passwordResetRequested);
    expect(
      passwordResetRequested.body.data.authPasswordResetRequest.status,
    ).toBe(true);

    const passwordResetUrl = new URL(
      await waitForEmailUrl(email, 'Reset your password'),
    );
    const passwordResetCallback = await request(ctx.baseUrl).get(
      `${passwordResetUrl.pathname}${passwordResetUrl.search}`,
    );
    const passwordResetLocation = new URL(
      passwordResetCallback.headers.location ?? '',
      ctx.baseUrl,
    );
    const passwordResetToken = passwordResetLocation.searchParams.get('token');

    expect(passwordResetCallback.status).toBe(302);
    expect(passwordResetToken).toBeTypeOf('string');
    if (!passwordResetToken) {
      throw new Error('Password reset token is missing');
    }

    const resetPassword = 'graphql-reset-password';
    const passwordReset = await gql(
      /* GraphQL */ `
        mutation AuthPasswordReset($input: AuthPasswordResetInput!) {
          authPasswordReset(input: $input)
        }
      `,
      {
        variables: {
          input: {
            newPassword: resetPassword,
            token: passwordResetToken,
          },
        },
      },
    );

    expectNoGraphQLErrors(passwordReset);
    expect(passwordReset.body.data.authPasswordReset).toBe(true);
    expect(
      (await signInWithEmail({ email, password: changedPassword })).status,
    ).toBe(401);
    const resetPasswordLogin = await signInWithEmail({
      email,
      password: resetPassword,
    });
    expect(resetPasswordLogin.status).toBe(200);

    const signedOut = await gql(
      /* GraphQL */ `
        mutation {
          authSignOut
        }
      `,
      { cookies: collectSetCookies(resetPasswordLogin) },
    );

    expectNoGraphQLErrors(signedOut);
    expect(signedOut.body.data.authSignOut).toBe(true);
    expect(collectSetCookies(signedOut).length).toBeGreaterThan(0);
  });

  it('changes a verified email through GraphQL after verifying the new address', async () => {
    const email = uniqueEmail('graphql-change-email');
    const newEmail = uniqueEmail('graphql-changed-email');
    const password = 'correct-horse-battery-staple';
    const registered = await signUpWithEmail({
      email,
      name: 'Email Change User',
      password,
    });

    expect(registered.status).toBe(200);
    await verifyEmail(email);

    const loggedIn = await signInWithEmail({ email, password });
    const cookies = collectSetCookies(loggedIn);
    expect(loggedIn.status).toBe(200);

    const changeRequested = await gql(
      /* GraphQL */ `
        mutation CurrentUserEmailChange($input: CurrentUserEmailChangeInput!) {
          currentUserEmailChange(input: $input)
        }
      `,
      {
        cookies,
        variables: {
          input: {
            callbackURL: `${ctx.baseUrl}/user?emailChangeCallback=true&newEmail=${encodeURIComponent(newEmail)}`,
            newEmail,
          },
        },
      },
    );

    expectNoGraphQLErrors(changeRequested);
    expect(changeRequested.body.data.currentUserEmailChange).toBe(true);

    const confirmationUrl = new URL(
      await waitForEmailUrl(email, 'Confirm your email change'),
    );
    const confirmed = await request(ctx.baseUrl).get(
      `${confirmationUrl.pathname}${confirmationUrl.search}`,
    );

    expect(confirmed.status).toBe(302);
    expect(confirmed.headers.location).toContain('emailChangeCallback=true');

    const verificationUrl = new URL(
      await waitForEmailUrl(newEmail, 'Verify your email address'),
    );
    // Better Auth refreshes the signed-in browser's session after the change.
    const verified = await request(ctx.baseUrl)
      .get(`${verificationUrl.pathname}${verificationUrl.search}`)
      .set('Cookie', toCookieHeader(cookies));
    const verificationCookies = collectSetCookies(verified);

    expect(verified.status).toBe(302);
    expect(verified.headers.location).toContain('emailChangeCallback=true');
    expect(verificationCookies.length).toBeGreaterThan(0);

    const currentUser = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            email
          }
        }
      `,
      { cookies: verificationCookies },
    );

    expectNoGraphQLErrors(currentUser);
    expect(currentUser.body.data.currentUser).toEqual({ email: newEmail });
    const [updatedUser] = await ctx.migrationOrm.em
      .getConnection()
      .execute<
        { email: string; email_verified: boolean }[]
      >('select email, email_verified from "user" where email = ?', [newEmail]);
    expect(updatedUser).toEqual({ email: newEmail, email_verified: true });
    expect((await signInWithEmail({ email, password })).status).toBe(401);
    expect((await signInWithEmail({ email: newEmail, password })).status).toBe(
      200,
    );
  });
});
