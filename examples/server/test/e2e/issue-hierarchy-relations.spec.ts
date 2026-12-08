import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { Agent } from 'node:http';
import { createServer } from 'node:net';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import type { Migration } from '@mikro-orm/migrations';
import {
  EntitySchema,
  MikroORM,
  PostgreSqlDriver,
} from '@mikro-orm/postgresql';
import { JwtService } from '@nest-boot/jwt';
import { type INestApplication, RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Client } from 'pg';
import request from 'supertest';

import { AppModule } from '@/app/app.module.js';

import { startWorkspaceAgentModel } from '../workspace-agent-model.fixture.js';

interface DbProbe {
  id: number;
}

const DbProbeSchema = new EntitySchema<DbProbe>({
  name: 'IssueRelationsE2eDbProbe',
  tableName: 'issue_relations_e2e_db_probe',
  properties: {
    id: {
      type: 'number',
      primary: true,
    },
  },
});

const execFileAsync = promisify(execFile);

const adminDatabaseUrl =
  process.env.SERVER_E2E_DATABASE_URL ??
  'postgresql://postgres:secret@localhost:35432/postgres';
const databaseName = `nest_boot_issue_relations_e2e_${process.pid}_${Date.now()}`;
const databaseUrl = (() => {
  const url = new URL(adminDatabaseUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
})();

const envKeys = [
  'NODE_ENV',
  'DB_URL',
  'DATABASE_URL',
  'REDIS_URL',
  'QUEUE_PREFIX',
  'S3_BUCKET',
  'S3_REGION',
  'APP_URL',
  'AUTH_URL',
  'APP_SECRET',
  'AUTH_SECRET',
  'AUTH_GITHUB_ENABLED',
  'AUTH_GITHUB_CLIENT_ID',
  'AUTH_GITHUB_CLIENT_SECRET',
  'AUTH_OIDC_ENABLED',
  'SMTP_URL',
  'PORT',
  'AGENT_MODEL',
  'ANTHROPIC_BASE_URL',
  'ANTHROPIC_API_KEY',
] as const;

const savedEnv = new Map<string, string | undefined>();
let uniqueCounter = 0;

interface HeaderResponse {
  headers: Record<string, string | string[] | undefined>;
}

interface GraphQLTestResponse {
  status: number;
  body: { errors?: unknown };
}

/**
 * Extracts raw Set-Cookie headers from an HTTP response.
 * @param response - HTTP response object.
 * @returns Cookie header strings.
 */
function collectCookies(response: HeaderResponse): string[] {
  const header = response.headers['set-cookie'];
  if (!header) {
    return [];
  }
  return Array.isArray(header) ? header : [header];
}

/**
 * Joins Cookie pairs from Set-Cookie headers into a Cookie request header.
 * @param cookies - Array of Set-Cookie strings.
 * @returns Joined Cookie header string.
 */
function cookieHeader(cookies: string[]): string {
  return cookies.map((cookie) => cookie.split(';')[0]).join('; ');
}

/**
 * Asserts an HTTP 200 GraphQL response free of execution errors.
 * @param response - Supertest response object.
 */
function expectNoGraphQLErrors(response: GraphQLTestResponse) {
  expect(response.body.errors).toBeUndefined();
  expect(response.status).toBe(200);
}

/**
 * Allocates an available localhost TCP port for the test HTTP server.
 * @returns Bound free port number.
 */
async function getFreePort(): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Could not bind free port'));
        return;
      }
      const { port } = address;
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve(port);
        }
      });
    });
  });
}

type MigrationOrm = Awaited<ReturnType<typeof createMigrationOrm>>;

type MigrationConstructor = new (
  driver: ReturnType<MigrationOrm['em']['getDriver']>,
  config: MigrationOrm['config'],
) => Migration;

/**
 * Opens a temporary MikroORM connection for applying database migrations.
 * @param clientUrl - PostgreSQL connection string for the test database.
 * @returns Initialized MikroORM instance.
 */
function createMigrationOrm(clientUrl: string) {
  return MikroORM.init({
    driver: PostgreSqlDriver,
    clientUrl,
    entities: [DbProbeSchema],
    allowGlobalContext: true,
  });
}

/**
 * Applies SQL migrations directly without emitting per-database snapshot files.
 * @param clientUrl - PostgreSQL connection string for the test database.
 */
async function applyMigrations(clientUrl: string): Promise<void> {
  const orm = await createMigrationOrm(clientUrl);
  try {
    const migrationFiles = (
      await readdir(`${process.cwd()}/src/database/migrations`)
    )
      .filter((file) => /^Migration.*\.ts$/.test(file))
      .sort();

    for (const file of migrationFiles) {
      const migrationModule = (await import(
        pathToFileURL(`${process.cwd()}/src/database/migrations/${file}`).href
      )) as Record<string, unknown>;
      const MigrationClass = Object.values(migrationModule).find(
        (value) =>
          typeof value === 'function' && value.name.startsWith('Migration'),
      ) as MigrationConstructor | undefined;

      if (!MigrationClass) {
        throw new Error(`Migration class not found in ${file}`);
      }

      const migration = new MigrationClass(orm.em.getDriver(), orm.config);

      await orm.em.transactional(async (em) => {
        const tx = em.getTransactionContext();
        if (tx) {
          migration.setTransactionContext(tx);
        }
        await migration.up();
        for (const statement of migration.getQueries()) {
          await em.execute(statement);
        }
      });
    }
  } finally {
    await orm.close(true);
  }
}

describe('Issue sub-issues hierarchy and typed relations (e2e)', () => {
  let app: INestApplication | undefined;
  let baseUrl: string;
  let agent: Agent;
  let agentModel: Awaited<ReturnType<typeof startWorkspaceAgentModel>>;

  beforeAll(async () => {
    for (const key of envKeys) {
      savedEnv.set(key, process.env[key]);
    }

    const adminClient = new Client({ connectionString: adminDatabaseUrl });
    await adminClient.connect();
    try {
      await adminClient.query(
        `CREATE DATABASE "${databaseName}" WITH ENCODING 'UTF8'`,
      );
    } finally {
      await adminClient.end();
    }

    agentModel = await startWorkspaceAgentModel();
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;

    process.env.NODE_ENV = 'testing';
    delete process.env.DB_URL;
    process.env.DATABASE_URL = databaseUrl;
    process.env.REDIS_URL =
      process.env.SERVER_E2E_REDIS_URL ??
      process.env.REDIS_URL ??
      'redis://127.0.0.1:36379/0';
    process.env.QUEUE_PREFIX = databaseName;
    process.env.S3_BUCKET = 'example-uploads';
    process.env.S3_REGION = 'us-east-1';
    process.env.APP_URL = baseUrl;
    process.env.AUTH_URL = baseUrl;
    process.env.APP_SECRET = '1oAdy3zpD3S0t1AdAqPTlj4Hhkyx83pT2UlNGfS4P2c';
    process.env.AUTH_SECRET = 'R4vWrEDXeeor7VzGzQsdbQobOFtv2nRrlhOVTGpOteA';
    process.env.AUTH_GITHUB_ENABLED = 'true';
    process.env.AUTH_GITHUB_CLIENT_ID = 'github-client-id';
    process.env.AUTH_GITHUB_CLIENT_SECRET = 'github-client-secret';
    process.env.AUTH_OIDC_ENABLED = 'false';
    process.env.SMTP_URL =
      process.env.SERVER_E2E_SMTP_URL ?? 'smtp://127.0.0.1:31025';
    process.env.PORT = String(port);
    process.env.AGENT_MODEL = 'anthropic/claude-sonnet-4-6';
    process.env.ANTHROPIC_BASE_URL = agentModel.url;
    process.env.ANTHROPIC_API_KEY = 'local-test';

    if (!['1', 'true'].includes(process.env.E2E_SKIP_BUILD ?? '')) {
      await execFileAsync('pnpm', ['build'], {
        cwd: process.cwd(),
        env: process.env,
      });
    }
    await applyMigrations(databaseUrl);

    app = await NestFactory.create(AppModule, { logger: false, cors: true });
    const { jwksPath } = app.get(JwtService);
    app.setGlobalPrefix('api', {
      exclude: [{ path: jwksPath, method: RequestMethod.GET }],
    });
    app.enableShutdownHooks();
    await app.listen(port, '127.0.0.1');
    agent = new Agent({ keepAlive: false });
  }, 120_000);

  afterAll(async () => {
    agent?.destroy();
    await app?.close();
    agentModel?.server.close();

    const adminClient = new Client({ connectionString: adminDatabaseUrl });
    await adminClient.connect();
    try {
      await adminClient.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1',
        [databaseName],
      );
      await adminClient.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
    } finally {
      await adminClient.end();
    }

    for (const [key, value] of savedEnv.entries()) {
      if (value === undefined) {
        Reflect.deleteProperty(process.env, key);
      } else {
        process.env[key] = value;
      }
    }
    savedEnv.clear();
  }, 60_000);

  const gql = (
    query: string,
    options: {
      cookies?: string[];
      workspaceId?: string;
      bearerToken?: string;
      variables?: Record<string, unknown>;
    } = {},
  ) => {
    const req = request(baseUrl)
      .post('/api/graphql')
      .agent(agent)
      .send({ query, variables: options.variables });
    if (options.cookies) {
      req.set('Cookie', cookieHeader(options.cookies));
    }
    if (options.workspaceId) {
      req.set('x-workspace', options.workspaceId);
    }
    if (options.bearerToken) {
      req.set('Authorization', `Bearer ${options.bearerToken}`);
    }
    return req;
  };

  const createAuthenticatedUser = async (name: string) => {
    uniqueCounter += 1;
    const email = `issue-rel-${uniqueCounter}-${randomUUID().slice(0, 8)}@example.com`;
    const password = 'correct-horse-battery-staple';
    const signUpRes = await request(baseUrl)
      .post('/api/auth/sign-up/email')
      .send({ name, email, password });
    expect(signUpRes.status).toBe(200);

    const dbClient = new Client({ connectionString: databaseUrl });
    await dbClient.connect();
    try {
      await dbClient.query(
        'update "user" set "email_verified" = true where "email" = $1',
        [email],
      );
    } finally {
      await dbClient.end();
    }

    const signInRes = await request(baseUrl)
      .post('/api/auth/sign-in/email')
      .send({ email, password });
    expect(signInRes.status).toBe(200);
    return { cookies: collectCookies(signInRes), email };
  };

  const createWorkspace = async (cookies: string[], name: string) => {
    uniqueCounter += 1;
    const slug = `ws-${uniqueCounter}-${randomUUID().slice(0, 8)}`;
    const res = await gql(
      'mutation ($input: CreateWorkspaceInput!) { createWorkspace(input: $input) { id } }',
      { cookies, variables: { input: { name, slug } } },
    );
    expectNoGraphQLErrors(res);
    return { ...(res.body.data.createWorkspace as { id: string }), slug };
  };

  const workspaceStates = async (scope: {
    cookies: string[];
    workspaceId: string;
  }) => {
    const res = await gql(
      'query { selectedWorkspace { states(first: 20) { edges { node { id name type } } } } }',
      scope,
    );
    expectNoGraphQLErrors(res);
    return res.body.data.selectedWorkspace.states.edges.map(
      ({ node }: { node: { id: string; name: string; type: string } }) => node,
    ) as { id: string; name: string; type: string }[];
  };

  const requireStateByType = (
    states: readonly { id: string; name: string; type: string }[],
    type: string,
  ) => {
    const match = states.find((state) => state.type === type);
    if (!match) {
      throw new Error(`Missing workflow state of type ${type}`);
    }
    return match;
  };

  const createIssue = async (
    scope: { cookies: string[]; workspaceId: string },
    input: Record<string, unknown>,
  ) => {
    const res = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id number title parent { id } state { id type } } }',
      { ...scope, variables: { input } },
    );
    expectNoGraphQLErrors(res);
    return res.body.data.createIssue as {
      id: string;
      number: number;
      title: string;
      parent: { id: string } | null;
      state: { id: string; type: string };
    };
  };

  it('manages sub-issue hierarchies, progress summaries, cycle checks, and parent cleanup', async () => {
    const owner = await createAuthenticatedUser('Hierarchy Owner');
    const home = await createWorkspace(owner.cookies, 'Hierarchy Home');
    const foreign = await createWorkspace(owner.cookies, 'Hierarchy Foreign');
    const scope = { cookies: owner.cookies, workspaceId: home.id };
    const foreignScope = { cookies: owner.cookies, workspaceId: foreign.id };

    const states = await workspaceStates(scope);
    const [foreignState] = await workspaceStates(foreignScope);
    const todoState = requireStateByType(states, 'UNSTARTED');
    const startedState = requireStateByType(states, 'STARTED');
    const doneState = requireStateByType(states, 'COMPLETED');
    const canceledState = requireStateByType(states, 'CANCELED');

    const parent = await createIssue(scope, {
      title: 'Parent epic',
      stateId: todoState.id,
      priority: 1,
    });
    const child1 = await createIssue(scope, {
      title: 'Child task 1',
      stateId: todoState.id,
      parentId: parent.id,
      priority: 2,
    });
    const grandchild = await createIssue(scope, {
      title: 'Grandchild task',
      stateId: todoState.id,
      parentId: child1.id,
      priority: 3,
    });
    const foreignIssue = await createIssue(foreignScope, {
      title: 'Foreign issue',
      stateId: foreignState.id,
      priority: 0,
    });

    const inspectHierarchy = async () => {
      const res = await gql(
        `query ($parentId: ID!, $childId: ID!) {
          parent: issue(id: $parentId) {
            id
            subIssueSummary { total completed started unstarted canceled }
            children(first: 10) { edges { node { id title } } }
          }
          child: issue(id: $childId) {
            id
            parent { id number state { type } }
          }
        }`,
        { ...scope, variables: { parentId: parent.id, childId: child1.id } },
      );
      expectNoGraphQLErrors(res);
      return res.body.data;
    };

    const initial = await inspectHierarchy();
    expect(initial.parent.subIssueSummary).toEqual({
      total: 1,
      completed: 0,
      started: 0,
      unstarted: 1,
      canceled: 0,
    });
    expect(initial.parent.children.edges).toEqual([
      { node: { id: child1.id, title: 'Child task 1' } },
    ]);
    expect(initial.child.parent).toEqual({
      id: parent.id,
      number: parent.number,
      state: { type: 'UNSTARTED' },
    });

    // State transitions update subIssueSummary counts accurately
    for (const [nextState, expected] of [
      [
        startedState,
        { total: 1, completed: 0, started: 1, unstarted: 0, canceled: 0 },
      ],
      [
        doneState,
        { total: 1, completed: 1, started: 0, unstarted: 0, canceled: 0 },
      ],
      [
        canceledState,
        { total: 1, completed: 0, started: 0, unstarted: 0, canceled: 1 },
      ],
    ] as const) {
      const updated = await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: child1.id, input: { stateId: nextState.id } },
        },
      );
      expectNoGraphQLErrors(updated);
      const afterState = await inspectHierarchy();
      expect(afterState.parent.subIssueSummary).toEqual(expected);
    }

    // Filter issues by parentId (null vs parent.id) and search query `parentId:null`
    const topLevelByFilter = await gql(
      'query ($filter: IssueFilter) { issues(first: 10, filter: $filter) { edges { node { id } } } }',
      { ...scope, variables: { filter: { parentId: { $eq: null } } } },
    );
    expectNoGraphQLErrors(topLevelByFilter);
    expect(topLevelByFilter.body.data.issues.edges).toEqual([
      { node: { id: parent.id } },
    ]);

    const childrenByQuery = await gql(
      'query ($query: String) { issues(first: 10, query: $query) { edges { node { id } } } }',
      { ...scope, variables: { query: `parentId:${parent.id}` } },
    );
    expectNoGraphQLErrors(childrenByQuery);
    expect(childrenByQuery.body.data.issues.edges).toEqual([
      { node: { id: child1.id } },
    ]);

    // Self-parent, ancestor cycle, cross-workspace parent, and archived parent are rejected
    for (const badParentId of [parent.id, grandchild.id, foreignIssue.id]) {
      const cycleRes = await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: { id: parent.id, input: { parentId: badParentId } },
        },
      );
      expect(cycleRes.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }

    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { archiveIssue(id: $id) { id } }', {
        ...scope,
        variables: { id: parent.id },
      }),
    );
    const archivedParentRes = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: {
            title: 'Rejected child',
            stateId: todoState.id,
            parentId: parent.id,
            priority: 0,
          },
        },
      },
    );
    expect(archivedParentRes.body.errors?.[0].extensions.code).toBe(
      'BAD_REQUEST',
    );
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { unarchiveIssue(id: $id) { id } }', {
        ...scope,
        variables: { id: parent.id },
      }),
    );

    const [concurrentChild, concurrentParentUpdate] = await Promise.all([
      gql(
        'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id parent { id } } }',
        {
          ...scope,
          variables: {
            input: {
              title: 'Concurrent child',
              stateId: todoState.id,
              parentId: parent.id,
              priority: 0,
            },
          },
        },
      ),
      gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id title } }',
        {
          ...scope,
          variables: {
            id: parent.id,
            input: { title: 'Parent concurrently updated' },
          },
        },
      ),
    ]);
    expectNoGraphQLErrors(concurrentChild);
    expectNoGraphQLErrors(concurrentParentUpdate);

    // Permanently deleting a parent clears child's parent_id while preserving the child
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { deleteIssue(id: $id, permanentlyDelete: true) }',
        { ...scope, variables: { id: child1.id } },
      ),
    );
    const afterPermanentDelete = await gql(
      'query ($id: ID!) { issue(id: $id) { id parent { id } } }',
      { ...scope, variables: { id: grandchild.id } },
    );
    expectNoGraphQLErrors(afterPermanentDelete);
    expect(afterPermanentDelete.body.data.issue).toEqual({
      id: grandchild.id,
      parent: null,
    });
  });

  it('enforces canonical issue relations, cycle checks, duplicate workflow transitions, and agent tools', async () => {
    const owner = await createAuthenticatedUser('Relations Owner');
    const home = await createWorkspace(owner.cookies, 'Relations Home');
    const scope = { cookies: owner.cookies, workspaceId: home.id };

    const createDupState = await gql(
      'mutation { createWorkflowState(input: { type: DUPLICATE, name: "Duplicate" }) { id type } }',
      scope,
    );
    expectNoGraphQLErrors(createDupState);
    const dupStateId = createDupState.body.data.createWorkflowState
      .id as string;

    const states = await workspaceStates(scope);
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

    const createRelationMutation = `mutation ($input: CreateIssueRelationInput!) {
      createIssueRelation(input: $input) {
        id
        type
        issue { id state { id type } canceledAt }
        relatedIssue { id state { id type } }
      }
    }`;

    // BLOCKED_BY(B, A) canonicalizes to BLOCKS(A, B)
    const blockedByRes = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueB.id,
          relatedIssueId: issueA.id,
          type: 'BLOCKED_BY',
        },
      },
    });
    expectNoGraphQLErrors(blockedByRes);
    const abRelationId = blockedByRes.body.data.createIssueRelation
      .id as string;
    expect(blockedByRes.body.data.createIssueRelation).toMatchObject({
      type: 'BLOCKS',
      issue: { id: issueA.id },
      relatedIssue: { id: issueB.id },
    });

    // B BLOCKS C, then reject C BLOCKS A and self-relation A BLOCKS A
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
      { issueId: issueA.id, relatedIssueId: issueC.id, type: 'BLOCKED_BY' },
      { issueId: issueA.id, relatedIssueId: issueA.id, type: 'BLOCKS' },
    ]) {
      const rejected = await gql(createRelationMutation, {
        ...scope,
        variables: { input: cycleInput },
      });
      expect(rejected.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    }

    // RELATES_TO symmetric canonicalization & duplicate check
    const relRes = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueA.id,
          relatedIssueId: issueC.id,
          type: 'RELATES_TO',
        },
      },
    });
    expectNoGraphQLErrors(relRes);
    const reverseDupRel = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueC.id,
          relatedIssueId: issueA.id,
          type: 'RELATES_TO',
        },
      },
    });
    expect(reverseDupRel.body.errors?.[0].extensions.code).toBe('CONFLICT');

    // DUPLICATE_OF transitions D -> DUPLICATE + canceledAt, exposes duplicateOf, rejects 2nd duplicate & cycles
    const dupRes = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueD.id,
          relatedIssueId: issueA.id,
          type: 'DUPLICATE_OF',
        },
      },
    });
    expectNoGraphQLErrors(dupRes);
    expect(dupRes.body.data.createIssueRelation).toMatchObject({
      type: 'DUPLICATE_OF',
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
          duplicateOf { id number }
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
          dupFilter: { type: { $eq: 'DUPLICATE_OF' } },
        },
      },
    );
    expectNoGraphQLErrors(dupInspect);
    expect(dupInspect.body.data.d).toMatchObject({
      state: { type: 'DUPLICATE' },
      duplicateOf: { id: issueA.id, number: issueA.number },
    });
    expect(dupInspect.body.data.a.relations.edges).toHaveLength(1);
    expect(dupInspect.body.data.a.inverseRelations.edges).toMatchObject([
      { node: { type: 'DUPLICATE_OF', issue: { id: issueD.id } } },
    ]);

    const secondDup = await gql(createRelationMutation, {
      ...scope,
      variables: {
        input: {
          issueId: issueD.id,
          relatedIssueId: issueB.id,
          type: 'DUPLICATE_OF',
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
          type: 'DUPLICATE_OF',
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

    // Reopening a duplicate issue into a non-duplicate state clears its DUPLICATE_OF relation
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
      'query ($id: ID!) { issue(id: $id) { state { type } canceledAt duplicateOf { id } } }',
      { ...scope, variables: { id: issueD.id } },
    );
    expectNoGraphQLErrors(reopenedInspect);
    expect(reopenedInspect.body.data.issue).toEqual({
      state: { type: 'UNSTARTED' },
      canceledAt: null,
      duplicateOf: null,
    });

    // deleteIssueRelation deletes a relation cleanly
    const delRel = await gql(
      'mutation ($id: ID!) { deleteIssueRelation(id: $id) }',
      { ...scope, variables: { id: abRelationId } },
    );
    expectNoGraphQLErrors(delRel);
    expect(delRel.body.data.deleteIssueRelation).toBe(abRelationId);

    // Mastra workspace agent tools exercise sub-issues & relations
    const runAgentTools = async (
      calls: { name: string; arguments: Record<string, unknown> }[],
    ) => {
      const scriptId = randomUUID();
      await request(baseUrl)
        .post('/api/agent/chat')
        .set('Cookie', cookieHeader(owner.cookies))
        .set('x-workspace', home.id)
        .send({
          trigger: 'submit-message',
          messages: [
            {
              id: randomUUID(),
              role: 'user',
              parts: [
                { type: 'text', text: JSON.stringify({ scriptId, calls }) },
              ],
            },
          ],
        })
        .expect(200);
      const run = agentModel.runs.get(scriptId);
      expect(run).toBeDefined();
      expect(run?.outputs).toHaveLength(calls.length);
      return (run?.outputs ?? []).map((output) =>
        typeof output === 'string'
          ? (JSON.parse(output) as Record<string, unknown>)
          : (output as Record<string, unknown>),
      );
    };

    const [createdChild, parentDetails, listedChildren] = await runAgentTools([
      {
        name: 'createIssue',
        arguments: {
          title: 'Agent sub-issue',
          stateId: todoState.id,
          parentId: issueA.id,
          priority: 0,
        },
      },
      { name: 'getIssue', arguments: { id: issueA.id } },
      { name: 'listIssues', arguments: { parentId: issueA.id } },
    ]);
    const agentChildId = createdChild.id as string;
    expect(parentDetails).toMatchObject({
      id: issueA.id,
      subIssueSummary: {
        total: 1,
        completed: 0,
        started: 0,
        unstarted: 1,
        canceled: 0,
      },
      duplicateOfId: null,
    });
    expect(listedChildren.issues).toEqual([
      expect.objectContaining({ id: agentChildId, parentId: issueA.id }),
    ]);

    const [createdAgentRel] = await runAgentTools([
      {
        name: 'createIssueRelation',
        arguments: {
          issueId: agentChildId,
          relatedIssueId: issueB.id,
          type: 'BLOCKED_BY',
        },
      },
      { name: 'listIssueRelations', arguments: { issueId: agentChildId } },
    ]);
    const agentRelId = createdAgentRel.id as string;
    expect(createdAgentRel).toEqual({
      id: agentRelId,
      type: 'BLOCKS',
      issueId: issueB.id,
      relatedIssueId: agentChildId,
    });

    const [listedAgentRels, deletedAgentRel, clearedChild] =
      await runAgentTools([
        { name: 'listIssueRelations', arguments: { issueId: agentChildId } },
        { name: 'deleteIssueRelation', arguments: { id: agentRelId } },
        {
          name: 'updateIssue',
          arguments: { id: agentChildId, input: { parentId: null } },
        },
      ]);
    expect(listedAgentRels.inverseRelations).toEqual([
      expect.objectContaining({
        id: agentRelId,
        type: 'BLOCKS',
        issueId: issueB.id,
        relatedIssueId: agentChildId,
      }),
    ]);
    expect(deletedAgentRel).toEqual({ id: agentRelId });
    expect(clearedChild).toMatchObject({ id: agentChildId, parentId: null });
  });
});
