import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

import request from 'supertest';

import {
  createPostgresE2eContext,
  expectNoGraphQLErrors,
  toCookieHeader,
} from '../postgres-server.fixture.js';
import { createServerEnv } from '../server-runtime.fixture.js';
import { createWorkspaceAuthHelpers } from '../workspace-auth.fixture.js';

const execFileAsync = promisify(execFile);

describe('Observability and CLI (e2e)', () => {
  const ctx = createPostgresE2eContext();
  const { gql } = ctx;
  const { createAuthenticatedUser, createWorkspace } =
    createWorkspaceAuthHelpers(ctx);

  it.each(['source', 'compiled'])(
    'executes the %s CLI entry with the shared AppModule and closes its resources',
    async (entry) => {
      const executable = entry === 'source' ? 'pnpm' : process.execPath;
      const entryArgs = entry === 'source' ? ['nb'] : ['dist/cli.js'];
      const result = await execFileAsync(
        executable,
        [...entryArgs, 'database', 'migration', 'check'],
        {
          cwd: process.cwd(),
          env: createServerEnv(),
          timeout: 60_000,
        },
      );
      expect(result.stdout).toContain('Schema is up-to-date.');
    },
    65_000,
  );

  it.each([
    ['development', 'src/cli.ts'],
    ['production', 'dist/cli.js'],
  ])(
    'opens the %s REPL through nb without touching the web build',
    async (mode, entry) => {
      const repl = execFileAsync('pnpm', ['nb', 'repl'], {
        env: { ...createServerEnv(), NODE_ENV: mode },
        timeout: 60_000,
      });
      repl.child.stdin?.end(
        'console.log(process.argv[1], get(ReplCommand).context.app.get(AppModule) === get(AppModule))\n.exit\n',
      );
      expect((await repl).stdout).toContain(`${resolve(entry)} true`);
      await access('dist/server/server.js');
      await request(ctx.baseUrl)
        .get('/logo.svg')
        .expect(200)
        .expect('Content-Type', /image\/svg/);
    },
    65_000,
  );

  it.each(['/', '/auth/login'])(
    'serves %s as a web page without an OAuth challenge',
    async (path) => {
      await request(ctx.baseUrl)
        .get(path)
        .set('Accept', 'text/html')
        .expect(200)
        .expect('Content-Type', /^text\/html/);
    },
  );

  it('exposes database and schedule queue health without authentication', async () => {
    const response = await request(ctx.baseUrl).get('/api/health').expect(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      details: {
        database: { status: 'up' },
        'queue.schedule': { status: 'up' },
      },
    });
  });

  it('serves Prometheus metrics to authenticated callers', async () => {
    await request(ctx.baseUrl).get('/metrics').expect(401);
    const user = await createAuthenticatedUser('Metrics reader');
    const metrics = await request(ctx.baseUrl)
      .get('/metrics')
      .set('Cookie', toCookieHeader(user.cookies))
      .expect(200)
      .expect('Content-Type', /^text\/plain;.*\bversion=0\.0\.4/);
    expect(metrics.text).toContain(
      '# TYPE process_cpu_user_seconds_total counter',
    );
  });

  it('logs GraphQL operation metadata and reports query cost', async () => {
    const result = await gql(
      'query ExampleGraphQLObservability { passwordPolicy { minLength } }',
    );
    expectNoGraphQLErrors(result);
    expect(result.body.extensions.cost).toMatchObject({
      requestedQueryCost: 1,
      actualQueryCost: 1,
      throttleStatus: {
        blocked: false,
        maximumAvailable: 100_000,
        restoreRate: 100,
      },
    });
    await vi.waitFor(() => {
      const entry = ctx.serverOutput
        .split('\n')
        .find((line) => line.includes('"name":"ExampleGraphQLObservability"'));
      assert.ok(entry, 'Expected the GraphQL operation log');
      expect(JSON.parse(entry).operation).toEqual({
        id: expect.stringMatching(/^[a-f0-9]{64}$/),
        name: 'ExampleGraphQLObservability',
        type: 'query',
      });
    });
  });

  it('rejects GraphQL operations above the cost limit', async () => {
    const pages = Array.from(
      { length: 10 },
      (_, index) =>
        `page${index}: projects(first: 100) { pageInfo { hasNextPage } }`,
    ).join(' ');
    const rejected = await gql(`query { ${pages} }`);
    expect(rejected.body.errors?.[0]?.message).toMatch(
      /^Query cost exceeds the limit:/,
    );
    expect(rejected.status).toBe(429);
    expect(rejected.body.errors[0].extensions.code).toBe('TOO_MANY_REQUESTS');
  });

  it('rejects missing, out-of-range, or mismatched pagination arguments', async () => {
    const user = await createAuthenticatedUser('Pagination reader');
    const workspace = await createWorkspace(user, 'Pagination validation');
    const options = { cookies: user.cookies, workspaceId: workspace.id };
    for (const args of [
      '',
      '(first: 101)',
      '(first: null, last: null)',
      '(first: 1, last: 1)',
      '(first: 1, before: "cursor")',
      '(last: 1, after: "cursor")',
    ]) {
      const response = await gql(
        `query { projects${args} { pageInfo { hasNextPage } } }`,
        options,
      );
      expect(response.status).toBe(200);
      expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
  });

  it('adds search and filter cost to the estimated and actual page cost', async () => {
    const user = await createAuthenticatedUser('Connection reader');
    const workspace = await createWorkspace(user, 'Connection costs');
    const options = { cookies: user.cookies, workspaceId: workspace.id };
    const explicit = await gql(
      'query { projects(first: 30) { edges { node { id } } } }',
      options,
    );
    expectNoGraphQLErrors(explicit);
    const requestedQueryCost: unknown =
      explicit.body.extensions.cost.requestedQueryCost;
    assert.strictEqual(requestedQueryCost, 32);
    const actualQueryCost: unknown =
      explicit.body.extensions.cost.actualQueryCost;
    assert.ok(
      typeof actualQueryCost === 'number',
      'Expected a numeric actual query cost',
    );

    const filteredQuery = `
      query ProjectListCost($query: String, $filter: ProjectFilter) {
        projects(first: 30, query: $query, filter: $filter) {
          edges { node { id } }
        }
      }
    `;
    for (const [variables, filterCost] of [
      [{ query: '   ', filter: {} }, 0],
      [{ query: 'name:demo' }, 1],
      [{ filter: { name: { $eq: 'demo' } } }, 1],
      [{ filter: { $or: [{ name: 'demo' }, { name: 'example' }] } }, 3],
      [{ filter: { name: { $in: ['a', 'b', 'c'] } } }, 3],
      [{ query: 'name:demo', filter: { name: { $ne: 'other' } } }, 3],
    ] as const) {
      const filtered = await gql(filteredQuery, { ...options, variables });
      expectNoGraphQLErrors(filtered);
      expect(filtered.body.extensions.cost).toMatchObject({
        requestedQueryCost: requestedQueryCost + filterCost,
        actualQueryCost: actualQueryCost + filterCost,
      });
    }

    const pageInfoOnly = await gql(
      'query ($filter: ProjectFilter) { projects(first: 1, filter: $filter) { pageInfo { hasNextPage } } }',
      { ...options, variables: { filter: { name: { $in: ['a', 'b', 'c'] } } } },
    );
    expectNoGraphQLErrors(pageInfoOnly);
    expect(pageInfoOnly.body.extensions.cost).toMatchObject({
      requestedQueryCost: 6,
      actualQueryCost: 5,
    });

    const invalid = await gql(filteredQuery, {
      ...options,
      variables: {
        filter: {
          $or: Array.from({ length: 6 }, (_, index) => ({
            name: `p-${index}`,
          })),
        },
      },
    });
    expect(invalid.body.errors?.[0]?.message).toContain(
      '$or cannot have more than 5 branches',
    );
  });

  it('charges a 10-point base plus the filters on standalone project counts', async () => {
    const user = await createAuthenticatedUser('Count reader');
    const workspace = await createWorkspace(user, 'Project count costs');
    const options = { cookies: user.cookies, workspaceId: workspace.id };
    for (const [query, expectedCost] of [
      ['{ projectsCount { count } }', 10],
      ['{ projectsCount { precision } }', 10],
      ['{ projectsCount(query: "name:demo") { count } }', 11],
      [
        'query ($filter: ProjectFilter) { projectsCount(filter: $filter) { precision } }',
        11,
      ],
      [
        'query ($filter: ProjectFilter) { projectsCount(query: "name:demo", filter: $filter) { count precision } }',
        13,
      ],
    ] as const) {
      const response = await gql(query, {
        ...options,
        variables: { filter: { name: { $ne: 'other' } } },
      });
      expectNoGraphQLErrors(response);
      expect(response.body.extensions.cost).toMatchObject({
        requestedQueryCost: expectedCost,
        actualQueryCost: expectedCost,
      });
    }
  });
});
