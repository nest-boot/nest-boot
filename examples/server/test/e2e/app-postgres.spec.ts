import assert from 'node:assert/strict';
import {
  type ChildProcessWithoutNullStreams,
  execFile,
  spawn,
} from 'node:child_process';
import {
  createPublicKey,
  type JsonWebKey,
  randomUUID,
  verify,
} from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { Agent, createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import type { Migration } from '@mikro-orm/migrations';
import {
  EntitySchema,
  MikroORM,
  PostgreSqlDriver,
} from '@mikro-orm/postgresql';
import { QueueManager } from '@nest-boot/queue';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Client } from 'pg';
import request from 'supertest';
import { v7 as uuidv7 } from 'uuid';

import { startWorkspaceAgentModel } from '../workspace-agent-model.fixture.js';

interface DbProbe {
  id: number;
}

const DbProbeSchema = new EntitySchema<DbProbe>({
  name: 'ExampleServerE2eDbProbe',
  tableName: 'example_server_e2e_db_probe',
  properties: {
    id: {
      type: 'number',
      primary: true,
    },
  },
});

const adminDatabaseUrl =
  process.env.SERVER_E2E_DATABASE_URL ??
  'postgresql://postgres:secret@localhost:35432/postgres';
const mailpitUrl =
  process.env.SERVER_E2E_MAILPIT_URL ?? 'http://127.0.0.1:38025';
const databaseName = `nest_boot_example_e2e_${process.pid}_${Date.now()}`;
const databaseUrl = databaseUrlFor(databaseName);
const execFileAsync = promisify(execFile);
const envKeys = [
  'NODE_ENV',
  'DB_URL',
  'DATABASE_URL',
  'REDIS_URL',
  'QUEUE_PREFIX',
  'S3_BUCKET',
  'S3_REGION',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'S3_ENDPOINT_URL',
  'S3_INTERNAL_ENDPOINT_URL',
  'S3_ROOT_PATH',
  'S3_FORCE_PATH_STYLE',
  'S3_BUCKET_ENDPOINT',
  'S3_INTERNAL_BUCKET_ENDPOINT',
  'APP_URL',
  'AUTH_URL',
  'APP_SECRET',
  'AUTH_SECRET',
  'AUTH_GITHUB_ENABLED',
  'AUTH_GITHUB_CLIENT_ID',
  'AUTH_GITHUB_CLIENT_SECRET',
  'AUTH_OIDC_ENABLED',
  'AUTH_OIDC_CLIENT_ID',
  'AUTH_OIDC_CLIENT_SECRET',
  'AUTH_OIDC_DISCOVERY_URL',
  'SMTP_URL',
  'PORT',
] as const;
const oldEnv = new Map<string, string | undefined>();
let uniqueCounter = 0;

const uuidV7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const agentConversationHistory = `
  query AgentConversationHistory($id: ID!, $last: Int = 40, $before: String) {
    agentConversation(id: $id) {
      messages(last: $last, before: $before) {
        edges { node { id role parts } }
        pageInfo { startCursor hasPreviousPage }
      }
    }
  }
`;

interface AuthenticatedUser {
  cookies: string[];
  email: string;
  password: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

interface WorkspaceFixture {
  id: string;
  name: string;
}

type AdminOrm = Awaited<ReturnType<typeof adminOrm>>;

type MigrationConstructor = new (
  driver: ReturnType<AdminOrm['em']['getDriver']>,
  config: AdminOrm['config'],
) => Migration;

describe('Server application PostgreSQL integration (e2e)', () => {
  let migrationOrm: AdminOrm;
  let serverProcess: ChildProcessWithoutNullStreams;
  let serverOutput = '';
  let baseUrl: string;
  let storageBaseUrl: string;
  let clientIndex = 0;
  let graphqlAgent: Agent;
  const imageFixtures = new Map<string, Buffer>();
  const temporaryImageTokens = new Map<string, string>();
  const blockedFileDeletes = new Set<string>();
  const fileStorage = createHttpServer((request, response) => {
    const url = new URL(request.url ?? '/', storageBaseUrl);
    if (request.method === 'POST' && url.searchParams.has('delete')) {
      let body = '';
      request.setEncoding('utf8');
      request.on('data', (chunk: string) => {
        body += chunk;
      });
      request.on('end', () => {
        for (const [, key] of body.matchAll(/<Key>([^<]+)<\/Key>/g)) {
          imageFixtures.delete(`/example-uploads/${key}`);
        }
        response.writeHead(200, { 'content-type': 'application/xml' });
        response.end('<DeleteResult/>');
      });
      return;
    }
    if (request.method === 'DELETE') {
      if (blockedFileDeletes.has(url.pathname)) {
        response.writeHead(403, { 'content-type': 'application/xml' });
        response.end('<Error><Code>AccessDenied</Code></Error>');
        return;
      }
      imageFixtures.delete(url.pathname);
      response.writeHead(204).end();
      return;
    }
    const source = request.headers['x-amz-copy-source'];
    if (request.method === 'PUT' && typeof source === 'string') {
      const image = imageFixtures.get(
        `/${decodeURIComponent(source).replace(/^\//, '')}`,
      );
      if (image) {
        imageFixtures.set(url.pathname, image);
        response.writeHead(200, { 'content-type': 'application/xml' });
        response.end(
          '<CopyObjectResult><ETag>"example"</ETag></CopyObjectResult>',
        );
        return;
      }
    }
    const image = imageFixtures.get(url.pathname);
    if (!image) {
      response.writeHead(404, { 'content-type': 'application/xml' });
      response.end('<Error><Code>NoSuchKey</Code></Error>');
      return;
    }
    if (request.method === 'HEAD') {
      response.writeHead(200, {
        'content-length': image.length,
        etag: '"example"',
        'content-type': url.pathname.endsWith('.txt')
          ? 'text/plain'
          : 'image/png',
        'x-amz-meta-storage-upload-token':
          temporaryImageTokens.get(url.pathname) ?? '',
      });
      response.end();
      return;
    }
    response.writeHead(200, {
      'cache-control': url.searchParams.get('response-cache-control') ?? '',
      'content-type':
        url.searchParams.get('response-content-type') ?? 'image/png',
    });
    response.end(image);
  });
  let workspaceAgentModel: Awaited<ReturnType<typeof startWorkspaceAgentModel>>;

  beforeEach(() => {
    // Independent cases get their own per-IP rate limit budget.
    const subnet = Math.floor(clientIndex / 254);
    const host = (clientIndex % 254) + 1;
    graphqlAgent = new Agent({ localAddress: `127.0.${subnet}.${host}` });
    clientIndex++;
  });

  let retentionWorker: INestApplicationContext | undefined;

  afterEach(async () => {
    graphqlAgent.destroy();
    await retentionWorker?.close();
    retentionWorker = undefined;
  });

  /**
   * Starts the file and schedule consumers for this test database.
   * @returns The worker application context.
   */
  async function startWorker() {
    if (!retentionWorker) {
      const { AppModule } = await import('../../src/app/app.module.js');
      retentionWorker = await NestFactory.createApplicationContext(AppModule, {
        logger: false,
      });
      await retentionWorker.get(QueueManager).start(['schedule', 'file']);
    }
    return retentionWorker;
  }

  /**
   * Runs jobs through the same queue worker for the duration of this test.
   * @param names - Registered retention schedule names.
   */
  async function runRetentionSchedules(names: string[]) {
    const worker = await startWorker();
    const queue = worker
      .get(QueueManager)
      .getQueues()
      .find(({ name }) => name === 'schedule');
    if (!queue) {
      throw new Error('Expected the schedule queue');
    }
    expect(await queue.getJobSchedulers()).toEqual(
      expect.arrayContaining(
        names.map((key) =>
          expect.objectContaining({ key, pattern: '0 * * * *' }),
        ),
      ),
    );
    for (const name of names) {
      const job = await queue.add('run', { name });
      await job.waitUntilFinished(queue.queueEvents, 5_000);
    }
  }

  beforeAll(async () => {
    setTestEnv();
    await createDatabase();
    migrationOrm = await adminOrm(databaseUrl);
    await applyMigrations(migrationOrm);

    if (!['1', 'true'].includes(process.env.E2E_SKIP_BUILD ?? '')) {
      await execFileAsync('pnpm', ['build'], {
        cwd: process.cwd(),
        env: process.env,
      });
    }

    const port = await getFreePort();
    process.env.PORT = String(port);
    baseUrl = `http://127.0.0.1:${port}`;
    process.env.AUTH_URL = baseUrl;
    workspaceAgentModel = await startWorkspaceAgentModel();
    await new Promise<void>((resolve) =>
      fileStorage.listen(0, '127.0.0.1', resolve),
    );
    const address = fileStorage.address();
    if (!address || typeof address === 'string') {
      throw new Error('The test storage server is not listening on a TCP port');
    }
    storageBaseUrl = `http://127.0.0.1:${address.port}`;
    Object.assign(process.env, {
      S3_ACCESS_KEY_ID: 'example-test-key',
      S3_SECRET_ACCESS_KEY: 'example-test-secret',
      S3_ENDPOINT_URL: storageBaseUrl,
      S3_INTERNAL_ENDPOINT_URL: storageBaseUrl,
      S3_ROOT_PATH: '',
      S3_FORCE_PATH_STYLE: 'true',
      S3_BUCKET_ENDPOINT: 'false',
      S3_INTERNAL_BUCKET_ENDPOINT: 'false',
    });
    serverProcess = spawn(
      process.execPath,
      ['--trace-uncaught', 'dist/main.js'],
      {
        cwd: process.cwd(),
        env: {
          ...createServerEnv(),
          AGENT_MODEL: 'anthropic/claude-sonnet-4-6',
          ANTHROPIC_BASE_URL: workspaceAgentModel.url,
          ANTHROPIC_API_KEY: 'local-test',
        },
      },
    );
    serverProcess.stdout.on('data', (chunk: Buffer) => {
      serverOutput += chunk.toString();
    });
    serverProcess.stderr.on('data', (chunk: Buffer) => {
      serverOutput += chunk.toString();
    });

    await waitForServer(baseUrl, serverProcess, () => serverOutput);
  });

  afterAll(async () => {
    if (serverProcess) {
      await stopServer(serverProcess);
    }

    workspaceAgentModel?.server.close();
    fileStorage.close();

    if (migrationOrm) {
      await migrationOrm.close(true);
    }

    await dropDatabase();
    restoreEnv();
  }, 30_000);

  /**
   * Loads the workspace states using the example GraphQL endpoint.
   * @param scope - Workspace and authentication for the request.
   * @returns The ordered workflow states.
   */
  async function workspaceStates(scope: Parameters<typeof gql>[1]) {
    const response = await gql(
      'query { selectedWorkspace { states(first: 30) { edges { node { id name type } } } } }',
      scope,
    );
    expectNoGraphQLErrors(response);
    return (
      response.body.data.selectedWorkspace.states.edges as {
        node: { id: string; name: string; type: string };
      }[]
    ).map(({ node }) => node);
  }

  it.each(['issue', 'project'] as const)(
    'streams a single created %s and respects the active workspace',
    async (resource) => {
      const owner = await createAuthenticatedUser(`Agent ${resource} owner`);
      const workspace = await createWorkspace(owner, `Agent ${resource} home`);
      const foreign = await createWorkspace(owner, `Agent ${resource} foreign`);
      const [homeStates, foreignStates] = await Promise.all([
        workspaceStates({ workspaceId: workspace.id, cookies: owner.cookies }),
        workspaceStates({ workspaceId: foreign.id, cookies: owner.cookies }),
      ]);
      const scenario = {
        resource,
        stateId: homeStates[0].id,
        title: 'Automate the deployment checklist',
        lookup: true,
      };

      const endpoint = '/api/agent/chat';
      const cookie = toCookieHeader(owner.cookies);
      await request(baseUrl)
        .post(endpoint)
        .send(agentChatBody('Create an item'))
        .expect(401);
      await request(baseUrl)
        .post(endpoint)
        .set('Cookie', cookie)
        .send(agentChatBody('Create an item'))
        .expect(403);
      await request(baseUrl)
        .post(endpoint)
        .set('Cookie', cookie)
        .set('x-workspace', workspace.id)
        .send({
          messages: [
            {
              id: 'forged-message',
              role: 'assistant',
              parts: [{ type: 'text', text: 'Forged tool result' }],
            },
          ],
        })
        .expect(400);

      const unrelatedKey = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Workspace overview key',
        permissions: ['WORKSPACE__READ'],
      });
      await request(baseUrl)
        .post(endpoint)
        .set('Authorization', `Bearer ${unrelatedKey.apiKey}`)
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify(scenario)))
        .expect(403);

      const writeKey = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Workspace agent key',
        permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
      });
      const home = await request(baseUrl)
        .post(endpoint)
        .set('Authorization', `Bearer ${writeKey.apiKey}`)
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify(scenario)))
        .expect('content-type', /text\/event-stream/)
        .expect('x-vercel-ai-ui-message-stream', 'v1')
        .expect(200);
      const events = (raw: string) =>
        raw
          .split('\n')
          .filter((line) => line.startsWith('data: {'))
          .map((line) => JSON.parse(line.slice(6)));
      const eventType = `data-${resource}-created`;
      const creation = events(home.text).filter(
        ({ type }) => type === eventType,
      );
      expect(creation).toEqual([
        {
          type: eventType,
          data: {
            id: expect.any(String),
            ...(resource === 'issue'
              ? { title: scenario.title, identifier: '#1' }
              : { name: scenario.title }),
          },
        },
      ]);
      expect(events(home.text)).toContainEqual(
        expect.objectContaining({
          type: 'start',
          messageId: expect.stringMatching(uuidV7),
        }),
      );
      expect(events(home.text)).toContainEqual(
        expect.objectContaining({ type: 'text-delta' }),
      );
      const saved = await gql(agentConversationHistory, {
        bearerToken: writeKey.apiKey,
        workspaceId: workspace.id,
        variables: { id: home.headers['x-agent-thread-id'] },
      });
      expectNoGraphQLErrors(saved);
      expect(
        saved.body.data.agentConversation.messages.edges.flatMap(
          ({ node }: { node: { parts: unknown[] } }) => node.parts,
        ),
      ).toContainEqual(creation[0]);
      const lookups = JSON.stringify(
        workspaceAgentModel.lookupResults.filter(
          (result) => result.resource === resource,
        ),
      );
      expect(lookups).toContain(scenario.stateId);
      expect(lookups).not.toContain(foreignStates[0].id);

      if (resource === 'issue') {
        const blocked = await request(baseUrl)
          .post(endpoint)
          .set('Cookie', cookie)
          .set('x-workspace', workspace.id)
          .send(
            agentChatBody(
              JSON.stringify({
                ...scenario,
                stateId: foreignStates[0].id,
                title: 'Cross-workspace attempt',
                lookup: false,
              }),
            ),
          )
          .expect(200);
        expect(events(blocked.text)).not.toContainEqual(
          expect.objectContaining({ type: eventType }),
        );
      }

      const list = `query {
      resources: ${resource === 'issue' ? 'issues' : 'projects'}(first: 10) {
        edges { node { id label: ${resource === 'issue' ? 'title' : 'name'} } }
      }
    }`;
      const homeResources = await gql(list, {
        workspaceId: workspace.id,
        cookies: owner.cookies,
      });
      const foreignResources = await gql(list, {
        workspaceId: foreign.id,
        cookies: owner.cookies,
      });
      expectNoGraphQLErrors(homeResources);
      expectNoGraphQLErrors(foreignResources);
      expect(homeResources.body.data.resources.edges).toEqual([
        { node: { id: creation[0].data.id, label: scenario.title } },
      ]);
      expect(foreignResources.body.data.resources.edges).toEqual([]);
    },
  );

  it('uses GraphQL-equivalent workspace queries and mutations through agent tools', async () => {
    const owner = await createAuthenticatedUser('Agent tools owner');
    const workspace = await createWorkspace(owner, 'Agent tools home');
    const foreign = await createWorkspace(owner, 'Agent tools foreign');
    /**
     * Creates a project and issue through the GraphQL entry points.
     * @param workspaceId - Workspace to seed.
     * @param title - Name for the project and issue.
     * @returns The seeded resource IDs.
     */
    async function seed(workspaceId: string, title: string) {
      const options = { workspaceId, cookies: owner.cookies };
      const [{ id: stateId }] = await workspaceStates(options);
      const project = await gql(
        'mutation($input: CreateProjectInput!) { createProject(input: $input) { id } }',
        {
          ...options,
          variables: { input: { name: title } },
        },
      );
      expectNoGraphQLErrors(project);
      const projectId = project.body.data.createProject.id as string;
      const issue = await gql(
        'mutation($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
        {
          ...options,
          variables: {
            input: { title, stateId, projectId, priority: 0 },
          },
        },
      );
      expectNoGraphQLErrors(issue);
      return {
        projectId,
        issueId: issue.body.data.createIssue.id as string,
      };
    }
    const home = await seed(workspace.id, 'Workspace release');
    const other = await seed(foreign.id, 'Foreign release');
    const reader = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Agent query key',
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    const writer = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Agent mutation key',
      permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
    });
    interface ScriptCall {
      name: string;
      arguments: Record<string, unknown>;
    }
    /**
     * Drives the agent through a prescribed sequence of tool calls.
     * @param calls - Tool names and arguments the model should return.
     * @param apiKey - Workspace key, or omit it to use the owner session.
     * @returns The tools offered to the model and their results.
     */
    async function runTools(calls: ScriptCall[], apiKey?: string) {
      const scriptId = randomUUID();
      await request(baseUrl)
        .post('/api/agent/chat')
        .set(
          apiKey
            ? { Authorization: `Bearer ${apiKey}` }
            : { Cookie: toCookieHeader(owner.cookies) },
        )
        .set('x-workspace', workspace.id)
        .send(agentChatBody(JSON.stringify({ scriptId, calls })))
        .expect(200);
      const run = workspaceAgentModel.runs.get(scriptId);
      expect(run?.outputs).toHaveLength(calls.length);
      return {
        available: run?.available,
        outputs: run?.outputs.map((output) =>
          typeof output === 'string' ? JSON.parse(output) : output,
        ),
      };
    }
    const read = await runTools(
      [
        {
          name: 'listIssues',
          arguments: { number: 1, first: 1 },
        },
        { name: 'countIssues', arguments: { number: 1 } },
        {
          name: 'listProjects',
          arguments: { name: 'Workspace release' },
        },
        { name: 'countProjects', arguments: { name: 'Workspace release' } },
      ],
      reader.apiKey,
    );
    expect(read.available).toEqual(
      expect.arrayContaining(['getIssue', 'getProject', 'listWorkflowStates']),
    );
    expect(read.available).not.toContain('updateIssue');
    expect(read.available).not.toContain('moveIssue');
    expect(read.available).not.toContain('deleteIssue');
    expect(read.available).not.toContain('archiveProject');
    expect(read.available).not.toContain('updateProject');
    expect(read.available).not.toContain('createWorkflowState');
    expect(read.outputs).toEqual([
      {
        issues: [
          expect.objectContaining({
            id: home.issueId,
            projectId: home.projectId,
          }),
        ],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
      {
        projects: [
          {
            id: home.projectId,
            name: 'Workspace release',
            archivedAt: null,
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
    const isolated = await runTools(
      [
        { name: 'listIssues', arguments: { number: 500 } },
        { name: 'getProject', arguments: { id: other.projectId } },
        { name: 'listIssues', arguments: { projectId: home.projectId } },
      ],
      reader.apiKey,
    );
    expect(isolated.outputs).toEqual([
      { issues: [], nextCursor: null },
      null,
      {
        issues: [expect.objectContaining({ id: home.issueId })],
        nextCursor: null,
      },
    ]);
    const discussion = 'Verify the deployment checklist';
    const createDiscussion = await runTools([
      {
        name: 'createComment',
        arguments: { issueId: home.issueId, body: discussion },
      },
      { name: 'listComments', arguments: { issueId: home.issueId } },
      {
        name: 'createLabel',
        arguments: { name: 'Deployment', color: '#245988' },
      },
      { name: 'listFiles', arguments: {} },
    ]);
    expect(createDiscussion.outputs).toEqual([
      { id: expect.any(String), body: discussion },
      {
        comments: [{ id: expect.any(String), body: discussion }],
        nextCursor: null,
      },
      expect.objectContaining({ id: expect.any(String), name: 'Deployment' }),
      { files: [], nextCursor: null },
    ]);
    const labelId = createDiscussion.outputs?.[2].id as string;
    const labelAssignment = await runTools([
      {
        name: 'setIssueLabels',
        arguments: { issueId: home.issueId, labelIds: [labelId] },
      },
      { name: 'listLabels', arguments: { issueId: home.issueId } },
    ]);
    expect(labelAssignment.outputs).toEqual([
      [expect.objectContaining({ id: labelId })],
      { labels: [expect.objectContaining({ id: labelId })], nextCursor: null },
    ]);
    const readContent = await runTools(
      [
        { name: 'listComments', arguments: { issueId: home.issueId } },
        {
          name: 'listComments',
          arguments: { issueId: home.issueId, query: 'deployment' },
        },
        { name: 'getLabel', arguments: { id: labelId } },
        { name: 'listFiles', arguments: {} },
      ],
      reader.apiKey,
    );
    expect(readContent.available).toEqual(
      expect.arrayContaining(['listComments', 'getLabel', 'listFiles']),
    );
    for (const name of [
      'createComment',
      'createLabel',
      'setIssueLabels',
      'createFile',
      'deleteFile',
    ]) {
      expect(readContent.available).not.toContain(name);
    }
    expect(readContent.outputs).toEqual([
      {
        comments: [expect.objectContaining({ body: discussion })],
        nextCursor: null,
      },
      {
        comments: [expect.objectContaining({ body: discussion })],
        nextCursor: null,
      },
      expect.objectContaining({ id: labelId }),
      { files: [], nextCursor: null },
    ]);
    const workspaceScope = {
      workspaceId: workspace.id,
      cookies: owner.cookies,
    };
    const [{ id: stateId }, , , { id: doneStateId }] =
      await workspaceStates(workspaceScope);
    const update = await runTools(
      [
        {
          name: 'updateIssue',
          arguments: {
            id: home.issueId,
            input: {
              title: 'Release notes',
              projectId: null,
              dueAt: '2027-02-28T23:30:45.123-08:00',
              estimate: 5,
            },
          },
        },
        { name: 'getIssue', arguments: { id: home.issueId } },
        {
          name: 'updateIssue',
          arguments: {
            id: home.issueId,
            input: { stateId: doneStateId },
          },
        },
      ],
      writer.apiKey,
    );
    expect(update.available).toContain('updateIssue');
    expect(update.outputs).toEqual([
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueAt: '2027-03-01T07:30:45.123Z',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        title: 'Release notes',
        projectId: null,
        dueAt: '2027-03-01T07:30:45.123Z',
        estimate: 5,
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      }),
      expect.objectContaining({
        id: home.issueId,
        stateId: doneStateId,
        estimate: 5,
        startedAt: expect.any(String),
        completedAt: expect.any(String),
        canceledAt: null,
      }),
    ]);
    const anchor = await gql(
      'mutation($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...workspaceScope,
        variables: { input: { title: 'Reorder anchor', stateId, priority: 0 } },
      },
    );
    expectNoGraphQLErrors(anchor);
    const neighborId = anchor.body.data.createIssue.id as string;
    const manualOrder = await runTools(
      [
        {
          name: 'moveIssue',
          arguments: {
            id: home.issueId,
            input: { beforeId: neighborId },
          },
        },
        { name: 'listIssues', arguments: { orderBy: 'POSITION' } },
      ],
      writer.apiKey,
    );
    expect(manualOrder.available).toContain('moveIssue');
    expect(manualOrder.outputs).toEqual([
      expect.objectContaining({ id: home.issueId }),
      {
        issues: [
          expect.objectContaining({ id: home.issueId }),
          expect.objectContaining({ id: neighborId }),
        ],
        nextCursor: null,
      },
    ]);
    const projectSearch = await runTools(
      [
        {
          name: 'listIssues',
          arguments: {
            query: '#1',
            stateType: 'COMPLETED',
            labelId,
            assigneeId: null,
            priority: 0,
            estimate: 5,
            orderBy: 'ESTIMATE',
          },
        },
        {
          name: 'countIssues',
          arguments: { stateType: 'COMPLETED', labelId, estimate: 5 },
        },
        { name: 'listProjects', arguments: { query: 'release' } },
        { name: 'countProjects', arguments: { query: 'release' } },
      ],
      reader.apiKey,
    );
    expect(projectSearch.outputs).toEqual([
      {
        issues: [expect.objectContaining({ id: home.issueId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
      {
        projects: [expect.objectContaining({ id: home.projectId })],
        nextCursor: null,
      },
      { count: 1, precision: 'EXACT' },
    ]);
    const lifecycle = await runTools(
      [
        { name: 'archiveIssue', arguments: { id: home.issueId } },
        { name: 'deleteIssue', arguments: { id: home.issueId } },
        { name: 'unarchiveIssue', arguments: { id: home.issueId } },
      ],
      writer.apiKey,
    );
    expect(lifecycle.outputs).toEqual([
      expect.objectContaining({ archivedAt: expect.any(String) }),
      { id: home.issueId },
      expect.objectContaining({
        id: home.issueId,
        archivedAt: null,
        trashedAt: null,
      }),
    ]);
    const projectLifecycle = await runTools(
      [
        { name: 'deleteProject', arguments: { id: home.projectId } },
        { name: 'getProject', arguments: { id: home.projectId } },
        { name: 'unarchiveProject', arguments: { id: home.projectId } },
        { name: 'getProject', arguments: { id: home.projectId } },
      ],
      writer.apiKey,
    );
    expect(projectLifecycle.outputs).toEqual([
      { id: home.projectId },
      expect.objectContaining({
        id: home.projectId,
        trashedAt: expect.any(String),
      }),
      { id: home.projectId },
      expect.objectContaining({ id: home.projectId, trashedAt: null }),
    ]);
    const projectChanges = await runTools(
      [
        {
          name: 'updateProject',
          arguments: {
            id: home.projectId,
            input: { name: 'Release planning' },
          },
        },
        { name: 'archiveProject', arguments: { id: home.projectId } },
        { name: 'listProjects', arguments: { includeArchived: true } },
      ],
      writer.apiKey,
    );
    expect(projectChanges.outputs).toEqual([
      { id: home.projectId, name: 'Release planning', archivedAt: null },
      {
        id: home.projectId,
        name: 'Release planning',
        archivedAt: expect.any(String),
      },
      {
        projects: [
          {
            id: home.projectId,
            name: 'Release planning',
            archivedAt: expect.any(String),
            trashedAt: null,
          },
        ],
        nextCursor: null,
      },
    ]);
    const assignees = await runTools([
      { name: 'listIssueAssignees', arguments: {} },
    ]);
    expect(assignees.outputs).toEqual([
      {
        members: [{ id: expect.any(String), name: 'Agent tools owner' }],
        nextCursor: null,
      },
    ]);
    const states = await runTools([
      { name: 'listWorkflowStates', arguments: {} },
    ]);
    expect(states.outputs).toEqual([
      {
        states: expect.arrayContaining([
          expect.objectContaining({ name: 'Backlog' }),
        ]),
      },
    ]);
  });

  it('scopes shared and personal skills to the workspace and refreshes chat skills per request', async () => {
    const owner = await createAuthenticatedUser('Skill owner');
    const contributor = await createAuthenticatedUser('Skill contributor');
    const workspace = await createWorkspace(owner, 'Skill workspace');
    const foreign = await createWorkspace(owner, 'Other skill workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      contributor.email,
    );
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const memberScope = {
      cookies: contributor.cookies,
      workspaceId: workspace.id,
    };
    const foreignScope = { ...ownerScope, workspaceId: foreign.id };
    const fields =
      'id instructions member { id } createdBy { id } lastModifiedBy { id }';
    const create = `mutation ($input: CreateAgentSkillInput!) { createAgentSkill(input: $input) { ${fields} } }`;
    const update = `mutation ($id: ID!, $input: UpdateAgentSkillInput!) { updateAgentSkill(id: $id, input: $input) { ${fields} } }`;
    const remove = 'mutation ($id: ID!) { deleteAgentSkill(id: $id) }';
    const input = {
      name: 'issue-writing',
      title: 'Issue writing',
      description: 'Guidance for drafting issues.',
      instructions: '# Shared checklist',
    };
    const shared = await gql(create, {
      ...ownerScope,
      variables: { input: { ...input, shared: true } },
    });
    expectNoGraphQLErrors(shared);
    expect(shared.body.data.createAgentSkill.member).toBeNull();
    const sharedId = shared.body.data.createAgentSkill.id as string;
    const personalInput = { ...input, instructions: '# Personal checklist' };
    const personal = await gql(create, {
      ...memberScope,
      variables: { input: personalInput },
    });
    expectNoGraphQLErrors(personal);
    const personalId = personal.body.data.createAgentSkill.id as string;
    expect(personal.body.data.createAgentSkill).toEqual({
      id: personalId,
      member: { id: member.id },
      createdBy: { id: member.id },
      lastModifiedBy: { id: member.id },
      instructions: personalInput.instructions,
    });

    for (const [scope, ids] of [
      [ownerScope, [sharedId]],
      [memberScope, [sharedId, personalId]],
      [foreignScope, []],
    ] as const) {
      const response = await gql(
        'query { agentSkills(first: 10) { edges { node { id } } } }',
        scope,
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data.agentSkills.edges).toHaveLength(ids.length);
      expect(response.body.data.agentSkills.edges).toEqual(
        expect.arrayContaining(ids.map((id) => ({ node: { id } }))),
      );
    }
    const nested = await gql(
      'query { selectedWorkspace { agentSkills(first: 1) { edges { node { id } } } } currentWorkspaceMember { agentSkills(first: 1) { edges { node { id } } } } }',
      memberScope,
    );
    expectNoGraphQLErrors(nested);
    expect(nested.body.data).toEqual({
      selectedWorkspace: {
        agentSkills: { edges: [{ node: { id: sharedId } }] },
      },
      currentWorkspaceMember: {
        agentSkills: { edges: [{ node: { id: personalId } }] },
      },
    });

    for (const [scope, id, expected] of [
      [memberScope, sharedId, 'FORBIDDEN'],
      [ownerScope, personalId, 'NOT_FOUND'],
      [foreignScope, sharedId, 'NOT_FOUND'],
    ] as const) {
      const attempted = await gql(update, {
        ...scope,
        variables: { id, input: { instructions: '# Unauthorized update' } },
      });
      expect(attempted.body.errors?.[0].extensions.code).toBe(expected);
      const deleted = await gql(remove, { ...scope, variables: { id } });
      expect(deleted.body.errors?.[0].extensions.code).toBe(expected);
    }
    const duplicate = await gql(create, {
      ...memberScope,
      variables: { input },
    });
    expect(duplicate.body.errors?.[0].extensions.code).toBe('CONFLICT');
    const sharedDuplicate = await gql(create, {
      ...ownerScope,
      variables: { input: { ...input, shared: true } },
    });
    expect(sharedDuplicate.body.errors?.[0].extensions.code).toBe('CONFLICT');
    const promote = await gql(update, {
      ...memberScope,
      variables: { id: personalId, input: { shared: true } },
    });
    expect(promote.body.errors?.[0].extensions.code).toBe('FORBIDDEN');

    const activate = async (
      scope: typeof ownerScope,
      content: string,
      threadId?: string,
    ) => {
      const script = {
        scriptId: randomUUID(),
        calls: [{ name: 'skill', arguments: { name: input.name } }],
      };
      const chat = await request(baseUrl)
        .post('/api/agent/chat')
        .set({
          Cookie: toCookieHeader(scope.cookies),
          'x-workspace': scope.workspaceId,
        })
        .send(agentChatBody(JSON.stringify(script), threadId))
        .expect(200);
      const run = workspaceAgentModel.runs.get(script.scriptId);
      expect(run?.available).toContain('skill');
      expect(JSON.stringify(run?.outputs)).toContain(content);
      return chat.headers['x-agent-thread-id'];
    };
    await activate(ownerScope, input.instructions);
    const threadId = await activate(memberScope, personalInput.instructions);
    const instructions = '# Updated personal checklist';
    const changed = await gql(update, {
      ...memberScope,
      variables: { id: personalId, input: { instructions } },
    });
    expectNoGraphQLErrors(changed);
    expect(changed.body.data.updateAgentSkill).toMatchObject({
      instructions,
      member: { id: member.id },
    });
    await activate(memberScope, instructions, threadId);
    expectNoGraphQLErrors(
      await gql(remove, { ...memberScope, variables: { id: personalId } }),
    );
    await activate(memberScope, input.instructions, threadId);

    const added = await gql(create, { ...memberScope, variables: { input } });
    expectNoGraphQLErrors(added);
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { removeWorkspaceMember(id: $id) { id } }',
        { ...ownerScope, variables: { id: member.id } },
      ),
    );
    const remaining = await migrationOrm.em.execute<{ id: string }[]>(
      'select id from agent_skill where workspace_id = ?',
      [workspace.id],
    );
    expect(remaining).toEqual([{ id: sharedId }]);
  });

  it('records nullable workspace member audit fields for issues and projects', async () => {
    const owner = await createAuthenticatedUser('Audit owner');
    const contributor = await createAuthenticatedUser('Audit contributor');
    const workspace = await createWorkspace(owner, 'Audit workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      contributor.email,
    );
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const contributorScope = {
      cookies: contributor.cookies,
      workspaceId: workspace.id,
    };
    const audit = 'createdBy { id } lastModifiedBy { id }';
    const [{ id: stateId }] = await workspaceStates(contributorScope);
    const currentMember = await gql(
      'query { currentWorkspaceMember { id } }',
      ownerScope,
    );
    expectNoGraphQLErrors(currentMember);
    const ownerId = currentMember.body.data.currentWorkspaceMember.id as string;
    const initialAudit = {
      createdBy: { id: member.id },
      lastModifiedBy: { id: member.id },
    };
    const changedAudit = {
      createdBy: { id: member.id },
      lastModifiedBy: { id: ownerId },
    };

    const project = await gql(
      `mutation ($input: CreateProjectInput!) { createProject(input: $input) { id ${audit} } }`,
      {
        ...contributorScope,
        variables: { input: { name: 'Audited project' } },
      },
    );
    expectNoGraphQLErrors(project);
    expect(project.body.data.createProject).toMatchObject(initialAudit);
    const projectId = project.body.data.createProject.id as string;

    const issue = await gql(
      `mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id ${audit} } }`,
      {
        ...contributorScope,
        variables: {
          input: {
            projectId,
            stateId,
            title: 'Audited issue',
            priority: 0,
          },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    expect(issue.body.data.createIssue).toMatchObject(initialAudit);
    const issueId = issue.body.data.createIssue.id as string;
    const edited = await gql(
      `mutation { updateIssue(id: "${issueId}", input: { title: "Edited issue" }) { ${audit} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(edited);
    expect(edited.body.data.updateIssue).toEqual(changedAudit);

    const lifecycle = 'archivedAt archivedBy { id } trashedAt trashedBy { id }';
    const archive = `mutation { archiveIssue(id: "${issueId}") { ${lifecycle} } }`;
    const archived = await gql(archive, contributorScope);
    expectNoGraphQLErrors(archived);
    expect(archived.body.data.archiveIssue).toEqual({
      archivedAt: expect.any(String),
      archivedBy: { id: member.id },
      trashedAt: null,
      trashedBy: null,
    });
    const repeatedArchive = await gql(archive, ownerScope);
    expectNoGraphQLErrors(repeatedArchive);
    expect(repeatedArchive.body.data.archiveIssue).toEqual(
      archived.body.data.archiveIssue,
    );

    const deleteIssue = `mutation { deleteIssue(id: "${issueId}") }`;
    expectNoGraphQLErrors(await gql(deleteIssue, ownerScope));
    expectNoGraphQLErrors(await gql(deleteIssue, contributorScope));
    const readIssue = `query { issue(id: "${issueId}") { ${audit} ${lifecycle} } }`;
    const trashed = await gql(readIssue, ownerScope);
    expectNoGraphQLErrors(trashed);
    expect(trashed.body.data.issue).toEqual({
      ...changedAudit,
      ...archived.body.data.archiveIssue,
      trashedAt: expect.any(String),
      trashedBy: { id: ownerId },
    });
    const restoredIssue = await gql(
      `mutation { unarchiveIssue(id: "${issueId}") { ${lifecycle} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(restoredIssue);
    expect(restoredIssue.body.data.unarchiveIssue).toEqual({
      archivedAt: null,
      archivedBy: null,
      trashedAt: null,
      trashedBy: null,
    });

    const deletion = 'trashedAt trashedBy { id }';
    expectNoGraphQLErrors(
      await gql(`mutation { deleteProject(id: "${projectId}") }`, ownerScope),
    );
    const deleted = await gql(
      `query { project(id: "${projectId}") { ${deletion} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(deleted);
    expect(deleted.body.data.project).toEqual({
      trashedAt: expect.any(String),
      trashedBy: { id: ownerId },
    });
    const restored = await gql(
      `mutation { unarchiveProject(id: "${projectId}") { ${audit} ${deletion} } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.unarchiveProject).toEqual({
      ...changedAudit,
      trashedAt: null,
      trashedBy: null,
    });

    expectNoGraphQLErrors(await gql(archive, contributorScope));
    expectNoGraphQLErrors(await gql(deleteIssue, contributorScope));
    const removed = await gql(
      `mutation { removeWorkspaceMember(id: "${member.id}") { id } }`,
      ownerScope,
    );
    expectNoGraphQLErrors(removed);
    const result = await gql(readIssue, ownerScope);
    expectNoGraphQLErrors(result);
    expect(result.body.data.issue).toEqual({
      createdBy: null,
      lastModifiedBy: null,
      archivedAt: expect.any(String),
      archivedBy: null,
      trashedAt: expect.any(String),
      trashedBy: null,
    });
  });

  it('persists private agent threads and recalls only the selected conversation and its owner preferences', async () => {
    const owner = await createAuthenticatedUser('Agent thread owner');
    const member = await createAuthenticatedUser('Agent thread member');
    const workspace = await createWorkspace(owner, 'Agent thread workspace');
    const foreign = await createWorkspace(
      owner,
      'Agent thread other workspace',
    );
    await addWorkspaceMember(owner, workspace.id, member.email);
    const ownerHeaders = {
      Cookie: toCookieHeader(owner.cookies),
      'x-workspace': workspace.id,
    };
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const create = `mutation { createAgentConversation { id title } }`;
    const [first, second] = await Promise.all([
      gql(create, ownerScope),
      gql(create, ownerScope),
    ]);
    expectNoGraphQLErrors(first);
    expectNoGraphQLErrors(second);
    const firstId = first.body.data.createAgentConversation.id as string;
    const secondId = second.body.data.createAgentConversation.id as string;
    expect(firstId).toMatch(uuidV7);
    expect(secondId).toMatch(uuidV7);
    expect(firstId).not.toBe(secondId);

    const preference = 'Prefer numbered acceptance criteria';
    const firstScript = {
      scriptId: randomUUID(),
      calls: [
        {
          name: 'updateWorkingMemory',
          arguments: { memory: { issueWritingStyle: preference } },
        },
      ],
    };
    await request(baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send(agentChatBody(JSON.stringify(firstScript), firstId))
      .expect('x-agent-thread-id', firstId)
      .expect(200);
    expect(
      workspaceAgentModel.runs.get(firstScript.scriptId)?.available,
    ).toContain('updateWorkingMemory');

    const secondScript = { scriptId: randomUUID(), calls: [] };
    await request(baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send(agentChatBody(JSON.stringify(secondScript), secondId))
      .expect('x-agent-thread-id', secondId)
      .expect(200);
    const secondContext =
      workspaceAgentModel.runs.get(secondScript.scriptId)?.messages ?? [];
    expect(
      JSON.stringify(secondContext.filter(({ role }) => role === 'system')),
    ).toContain(preference);
    expect(
      JSON.stringify(secondContext.filter(({ role }) => role === 'user')),
    ).not.toContain(firstScript.scriptId);

    const followUp = { scriptId: randomUUID(), calls: [] };
    await request(baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send(agentChatBody(JSON.stringify(followUp), firstId))
      .expect(200);
    const firstContext =
      workspaceAgentModel.runs.get(followUp.scriptId)?.messages ?? [];
    expect(
      JSON.stringify(firstContext.filter(({ role }) => role === 'user')),
    ).toContain(firstScript.scriptId);
    expect(
      JSON.stringify(firstContext.filter(({ role }) => role === 'user')),
    ).not.toContain(secondScript.scriptId);

    const listQuery = `
      query AgentConversations($after: String) {
        agentConversations(first: 1, after: $after) {
          edges { node { id title createdAt updatedAt } }
          pageInfo { endCursor hasNextPage }
        }
      }
    `;
    const list = await gql(listQuery, ownerScope);
    expectNoGraphQLErrors(list);
    const connection = list.body.data.agentConversations;
    expect(connection.edges).toEqual([
      {
        node: {
          id: firstId,
          title: expect.stringContaining(firstScript.scriptId),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      },
    ]);
    expect(connection.pageInfo.hasNextPage).toBe(true);
    const next = await gql(listQuery, {
      ...ownerScope,
      variables: { after: connection.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(next);
    expect(next.body.data.agentConversations.edges).toEqual([
      {
        node: {
          id: secondId,
          title: expect.stringContaining(secondScript.scriptId),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      },
    ]);
    expect(next.body.data.agentConversations.pageInfo.hasNextPage).toBe(false);

    const history = await gql(agentConversationHistory, {
      ...ownerScope,
      variables: { id: firstId },
    });
    expectNoGraphQLErrors(history);
    expect(
      history.body.data.agentConversation.messages.edges.map(
        ({ node }: { node: { role: string } }) => node.role,
      ),
    ).toEqual(['user', 'assistant', 'user', 'assistant']);
    expect(JSON.stringify(history.body)).not.toContain(secondScript.scriptId);
    expect(JSON.stringify(history.body)).not.toContain('working_memory_data');

    const db = migrationOrm.em.getConnection();
    const conversations = await db.execute<
      { id: string; resource_id: string }[]
    >('select id, resource_id from agent_conversation where workspace_id = ?', [
      workspace.id,
    ]);
    const resourceId = conversations.find(
      ({ id }) => id === firstId,
    )?.resource_id;
    assert.ok(resourceId);
    expect(resourceId).toMatch(uuidV7);
    expect(conversations).toContainEqual({
      id: secondId,
      resource_id: resourceId,
    });
    expect(
      await db.execute(
        'select role from agent_message where conversation_id = ? order by created_at, id',
        [firstId],
      ),
    ).toEqual([
      { role: 'user' },
      { role: 'assistant' },
      { role: 'user' },
      { role: 'assistant' },
    ]);
    expect(
      await db.execute(
        'select id, working_memory::jsonb as memory from agent_memory where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([{ id: resourceId, memory: { issueWritingStyle: preference } }]);

    const otherWorkspaceReader = migrationOrm.em.fork({
      session: {
        role: 'authenticated',
        variables: { 'app.auth.workspace.id': foreign.id },
      },
    });
    expect(
      await otherWorkspaceReader.execute(
        'select id from agent_message where conversation_id = ?',
        [firstId],
      ),
    ).toEqual([]);

    const insertHiddenMessage = (workspaceId: string) =>
      db.execute(
        `insert into agent_message (id, workspace_id, conversation_id, role, content, created_at)
         values (?, ?, ?, 'system', ?, now())`,
        [
          randomUUID(),
          workspaceId,
          firstId,
          JSON.stringify({
            format: 2,
            parts: [{ type: 'text', text: 'Private system message' }],
          }),
        ],
      );
    await expect(insertHiddenMessage(foreign.id)).rejects.toMatchObject({
      code: '23503',
    });
    await insertHiddenMessage(workspace.id);
    const lastPage = await gql(agentConversationHistory, {
      ...ownerScope,
      variables: { id: firstId, last: 2 },
    });
    expectNoGraphQLErrors(lastPage);
    const tail = lastPage.body.data.agentConversation.messages;
    expect(tail.edges).toEqual(
      history.body.data.agentConversation.messages.edges.slice(2),
    );
    expect(tail.pageInfo.hasPreviousPage).toBe(true);
    const previous = await gql(agentConversationHistory, {
      ...ownerScope,
      variables: { id: firstId, last: 2, before: tail.pageInfo.startCursor },
    });
    expectNoGraphQLErrors(previous);
    const head = previous.body.data.agentConversation.messages;
    expect(head.edges).toEqual(
      history.body.data.agentConversation.messages.edges.slice(0, 2),
    );
    expect(head.pageInfo.hasPreviousPage).toBe(false);

    const isolatedScopes = [
      { cookies: member.cookies, workspaceId: workspace.id },
      { cookies: owner.cookies, workspaceId: foreign.id },
    ];
    for (const scope of isolatedScopes) {
      const isolated = await gql(listQuery, scope);
      expectNoGraphQLErrors(isolated);
      expect(isolated.body.data.agentConversations.edges).toEqual([]);
      const unavailable = await gql(agentConversationHistory, {
        ...scope,
        variables: { id: firstId },
      });
      expectNoGraphQLErrors(unavailable);
      expect(unavailable.body.data.agentConversation).toBeNull();
      await request(baseUrl)
        .post('/api/agent/chat')
        .set('Cookie', toCookieHeader(scope.cookies))
        .set('x-workspace', scope.workspaceId)
        .send(agentChatBody(JSON.stringify(secondScript), firstId))
        .expect(404);
    }
    await request(baseUrl)
      .post('/api/agent/chat')
      .set(ownerHeaders)
      .send({
        ...agentChatBody(JSON.stringify(secondScript), firstId),
        memory: { thread: firstId, resource: `workspace:${foreign.id}` },
      })
      .expect(400);
    const apiKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Private agent key',
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    const apiKeyHistory = await gql(agentConversationHistory, {
      bearerToken: apiKey.apiKey,
      workspaceId: workspace.id,
      variables: { id: firstId },
    });
    expectNoGraphQLErrors(apiKeyHistory);
    expect(apiKeyHistory.body.data.agentConversation).toBeNull();
    await request(baseUrl)
      .get('/api/agent/threads')
      .set(ownerHeaders)
      .expect(404);

    const port = await getFreePort();
    const peerUrl = `http://127.0.0.1:${port}`;
    const peer = spawn(process.execPath, ['dist/main.js'], {
      cwd: process.cwd(),
      env: { ...createServerEnv(), PORT: String(port) },
    });
    let peerOutput = '';
    peer.stdout.on('data', (chunk: Buffer) => {
      peerOutput += chunk.toString();
    });
    peer.stderr.on('data', (chunk: Buffer) => {
      peerOutput += chunk.toString();
    });
    try {
      await waitForServer(peerUrl, peer, () => peerOutput);
      const persisted = await request(peerUrl)
        .post('/api/graphql')
        .set(ownerHeaders)
        .send({ query: agentConversationHistory, variables: { id: firstId } })
        .expect(200);
      expectNoGraphQLErrors(persisted);
      expect(persisted.body.data).toEqual(history.body.data);
    } finally {
      await stopServer(peer);
    }
  }, 30_000);

  it.each(['source', 'compiled'])(
    'executes the %s CLI entry with the shared AppModule and closes its resources',
    async (entry) => {
      const executable = entry === 'source' ? 'pnpm' : process.execPath;
      const entryArgs = entry === 'source' ? ['exec', 'nb'] : ['dist/cli.js'];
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

  it('exposes database and schedule queue health without authentication', async () => {
    const response = await request(baseUrl).get('/api/health').expect(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      details: {
        database: { status: 'up' },
        'queue.schedule': { status: 'up' },
      },
    });
  });

  it('serves Prometheus metrics to authenticated callers', async () => {
    await request(baseUrl).get('/api/metrics').expect(401);
    const user = await createAuthenticatedUser('Metrics reader');
    const metrics = await request(baseUrl)
      .get('/api/metrics')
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
      const entry = serverOutput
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

  it('rejects GraphQL operations above the complexity limit', async () => {
    const pages = Array.from(
      { length: 10 },
      (_, index) =>
        `page${index}: projects(first: 100) { pageInfo { hasNextPage } }`,
    ).join(' ');
    const rejected = await gql(`query { ${pages} }`);
    expect(rejected.body.errors?.[0]?.message).toMatch(
      /^Query is too complex:/,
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

  it('adds search and filter complexity to the estimated and actual page cost', async () => {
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
        socialProviders {
          id
          name
        }
      }
    `);

    expectNoGraphQLErrors(result);
    expect(result.body.data.socialProviders).toEqual([
      { id: 'github', name: 'GitHub' },
    ]);

    const socialSignIn = await gql(
      /* GraphQL */ `
        mutation SignInSocial($input: AuthSignInSocialInput!) {
          signInSocial(input: $input) {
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
            provider: 'github',
            callbackURL: 'http://127.0.0.1/user/workspaces',
            errorCallbackURL: 'http://127.0.0.1/auth/login',
          },
        },
      },
    );

    expectNoGraphQLErrors(socialSignIn);
    expect(socialSignIn.body.data.signInSocial).toMatchObject({
      redirect: false,
      token: null,
      user: null,
    });
    expect(new URL(socialSignIn.body.data.signInSocial.url).origin).toBe(
      'https://github.com',
    );
    expect(collectRawSetCookies(socialSignIn).length).toBeGreaterThan(0);
  });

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

    const [credentialAccount] = await migrationOrm.em
      .getConnection()
      .execute<
        { account_id: string; issuer: string }[]
      >('select account_id, issuer from account where user_id = ?', [registered.body.user.id]);
    expect(credentialAccount).toEqual({
      account_id: String(registered.body.user.id),
      issuer: 'local:credential',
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

    const passwordResetRequested = await request(baseUrl)
      .post('/api/auth/request-password-reset')
      .send({
        email,
        redirectTo: `${baseUrl}/auth/reset-password`,
      });

    expect(passwordResetRequested.status).toBe(200);
    const passwordResetUrl = new URL(
      await waitForEmailUrl(email, 'Reset your password'),
    );
    const passwordResetToken = passwordResetUrl.pathname.split('/').at(-1);

    expect(passwordResetToken).toBeTypeOf('string');

    const passwordResetCallback = await request(baseUrl).get(
      `${passwordResetUrl.pathname}${passwordResetUrl.search}`,
    );

    expect(passwordResetCallback.status).toBe(302);
    expect(passwordResetCallback.headers.location).toContain(
      '/auth/reset-password?token=',
    );

    const newPassword = 'updated-correct-horse-battery-staple';
    const passwordReset = await request(baseUrl)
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
      'mutation($input: AuthSignUpInput!) { signUp(input: $input) { user { accounts(first: 1) { edges { node { id } } } } } }',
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
            'Cannot query field "user" on type "SignUpPayload"',
          ),
        }),
      ]),
    );
    expect(
      await migrationOrm.em
        .getConnection()
        .execute('select id from "user" where email = ?', [email]),
    ).toEqual([]);
  });

  it('supports email authentication through GraphQL with cookie sessions', async () => {
    const email = uniqueEmail('graphql-auth');
    const password = 'correct-horse-battery-staple';
    const registered = await gql(
      /* GraphQL */ `
        mutation SignUp($input: AuthSignUpInput!) {
          signUp(input: $input) {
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
    expect(registered.body.data.signUp).toEqual({
      id: expect.any(String),
      token: null,
    });
    const registeredUsers = await migrationOrm.em
      .getConnection()
      .execute('select id, name, email from "user" where email = ?', [email]);
    expect(registeredUsers).toEqual([
      { id: registered.body.data.signUp.id, name: 'GraphQL User', email },
    ]);
    const unauthenticated = await gql('query { currentUser { id } }', {
      cookies: collectSetCookies(registered),
    });
    expectNoGraphQLErrors(unauthenticated);
    expect(unauthenticated.body.data.currentUser).toBeNull();
    await verifyEmail(email);

    const loggedIn = await gql(
      /* GraphQL */ `
        mutation SignIn($input: AuthSignInInput!) {
          signIn(input: $input) {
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
    expect(loggedIn.body.data.signIn.user.email).toBe(email);
    expect(loggedIn.body.data.signIn.user.roles).toEqual(['USER']);
    expect(loggedIn.body.data.signIn.user.sessions.edges[0].node.current).toBe(
      true,
    );
    expect(
      loggedIn.body.data.signIn.user.accounts.edges[0].node.providerId,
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
        mutation RevokeSession($sessionId: ID!) {
          revokeCurrentUserSession(id: $sessionId)
        }
      `,
      {
        cookies,
        variables: { sessionId: otherSession.id },
      },
    );

    expectNoGraphQLErrors(revokedSession);
    expect(revokedSession.body.data.revokeCurrentUserSession).toBe(true);
    const revokedIdentity = await gql('query { currentUser { id } }', {
      cookies: otherCookies,
    });
    expectNoGraphQLErrors(revokedIdentity);
    expect(revokedIdentity.body.data.currentUser).toBeNull();

    const changedPassword = 'graphql-changed-password';
    const passwordChanged = await gql(
      /* GraphQL */ `
        mutation ChangePassword($input: AuthChangePasswordInput!) {
          changeCurrentUserPassword(input: $input) {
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
      passwordChanged.body.data.changeCurrentUserPassword.token,
    ).toBeTypeOf('string');
    expect(replacementCookies.length).toBeGreaterThan(0);
    expect((await signInWithEmail({ email, password })).status).toBe(401);
    expect(
      (await signInWithEmail({ email, password: changedPassword })).status,
    ).toBe(200);

    const passwordResetRequested = await gql(
      /* GraphQL */ `
        mutation RequestPasswordReset($input: AuthRequestPasswordResetInput!) {
          requestPasswordReset(input: $input) {
            status
          }
        }
      `,
      {
        variables: {
          input: {
            email,
            redirectTo: `${baseUrl}/auth/reset-password`,
          },
        },
      },
    );

    expectNoGraphQLErrors(passwordResetRequested);
    expect(passwordResetRequested.body.data.requestPasswordReset.status).toBe(
      true,
    );

    const passwordResetUrl = new URL(
      await waitForEmailUrl(email, 'Reset your password'),
    );
    const passwordResetCallback = await request(baseUrl).get(
      `${passwordResetUrl.pathname}${passwordResetUrl.search}`,
    );
    const passwordResetLocation = new URL(
      passwordResetCallback.headers.location ?? '',
      baseUrl,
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
        mutation ResetPassword($input: AuthResetPasswordInput!) {
          resetPassword(input: $input)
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
    expect(passwordReset.body.data.resetPassword).toBe(true);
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
          signOut
        }
      `,
      { cookies: collectSetCookies(resetPasswordLogin) },
    );

    expectNoGraphQLErrors(signedOut);
    expect(signedOut.body.data.signOut).toBe(true);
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
        mutation ChangeEmail($input: AuthChangeEmailInput!) {
          changeCurrentUserEmail(input: $input)
        }
      `,
      {
        cookies,
        variables: {
          input: {
            callbackURL: `${baseUrl}/user?emailChangeCallback=true&newEmail=${encodeURIComponent(newEmail)}`,
            newEmail,
          },
        },
      },
    );

    expectNoGraphQLErrors(changeRequested);
    expect(changeRequested.body.data.changeCurrentUserEmail).toBe(true);

    const confirmationUrl = new URL(
      await waitForEmailUrl(email, 'Confirm your email change'),
    );
    const confirmed = await request(baseUrl).get(
      `${confirmationUrl.pathname}${confirmationUrl.search}`,
    );

    expect(confirmed.status).toBe(302);
    expect(confirmed.headers.location).toContain('emailChangeCallback=true');

    const verificationUrl = new URL(
      await waitForEmailUrl(newEmail, 'Verify your email address'),
    );
    const verified = await request(baseUrl).get(
      `${verificationUrl.pathname}${verificationUrl.search}`,
    );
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
    const [updatedUser] = await migrationOrm.em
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

  it('lists API-key grants using the current issuer and credential ceilings', async () => {
    const owner = await createAuthenticatedUser('Key Catalog Owner');
    const issuer = await createAuthenticatedUser('Key Catalog Issuer');
    const workspace = await createWorkspace(owner, 'Key Catalog Workspace');
    const member = await addWorkspaceMember(owner, workspace.id, issuer.email);
    await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
      'WORKSPACE__UPDATE',
    ]);

    const query = `query {
      userApiKeyPermissions { permission grantable }
      workspaceApiKeyPermissions { permission grantable }
    }`;
    const result = await gql(query, {
      cookies: issuer.cookies,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(result);
    expect(
      result.body.data.workspaceApiKeyPermissions.filter(
        (option: { grantable: boolean }) => option.grantable,
      ),
    ).toEqual(
      [
        'WORKSPACE__READ',
        'WORKSPACE__UPDATE',
        'WORKSPACE_MEMBER__READ',
        'PROJECT_MANAGEMENT__READ',
        'PROJECT_MANAGEMENT__WRITE',
      ].map((permission) => ({ permission, grantable: true })),
    );
    expect(result.body.data.workspaceApiKeyPermissions).toContainEqual({
      permission: 'WORKSPACE_MEMBER__INVITE',
      grantable: false,
    });
    expect(result.body.data.userApiKeyPermissions).toContainEqual({
      permission: 'USER_API_KEY__WRITE',
      grantable: true,
    });
    expect(result.body.data.userApiKeyPermissions).toContainEqual({
      permission: 'USER__DELETE',
      grantable: false,
    });

    const key = await createUserApiKey(issuer, {
      name: 'Catalog-only key',
      permissions: ['WORKSPACE__UPDATE'],
    });
    const keyResult = await gql(query, {
      bearerToken: key.apiKey,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(keyResult);
    for (const options of Object.values<
      { permission: string; grantable: boolean }[]
    >(keyResult.body.data)) {
      expect(options.filter((option) => option.grantable)).toEqual([
        { permission: 'WORKSPACE__UPDATE', grantable: true },
      ]);
    }
  });

  it('lists configured user roles and assigns them through GraphQL', async () => {
    const administrator = await createAuthenticatedUser('Role Administrator');
    const target = await createAuthenticatedUser('Role Target');
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);

    const catalog = await gql(
      /* GraphQL */ `
        query UserRoleCatalog {
          userRoles {
            role
            grantable
          }
          userPermissions {
            permission
            grantable
          }
        }
      `,
      { cookies: administrator.cookies },
    );

    expectNoGraphQLErrors(catalog);
    expect(catalog.body.data.userRoles).toEqual(
      expect.arrayContaining([
        { role: 'ADMIN', grantable: true },
        { role: 'USER', grantable: true },
      ]),
    );
    expect(catalog.body.data.userPermissions).toContainEqual({
      permission: 'USER__SET_ROLES',
      grantable: true,
    });

    await migrationOrm.em
      .getConnection()
      .execute(
        `update "user" set roles = array['user'], permissions = array['user:set-roles', 'user:set-permissions'] where id = ?`,
        [administrator.user.id],
      );
    const limitedCatalog = await gql(
      `query { userRoles { role grantable } userPermissions { permission grantable } }`,
      { cookies: administrator.cookies },
    );
    expectNoGraphQLErrors(limitedCatalog);
    expect(limitedCatalog.body.data.userRoles).toEqual(
      expect.arrayContaining([
        { role: 'ADMIN', grantable: false },
        { role: 'USER', grantable: true },
      ]),
    );
    expect(limitedCatalog.body.data.userPermissions).toContainEqual({
      permission: 'USER__DELETE',
      grantable: false,
    });
    await migrationOrm.em
      .getConnection()
      .execute(
        `update "user" set roles = array['admin'], permissions = '{}' where id = ?`,
        [administrator.user.id],
      );

    const assigned = await gql(
      /* GraphQL */ `
        mutation SetUserRoles($id: ID!, $input: SetUserRolesInput!) {
          setUserRoles(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          id: target.user.id,
          input: { roles: ['ADMIN'] },
        },
      },
    );

    expectNoGraphQLErrors(assigned);
    expect(assigned.body.data.setUserRoles).toEqual({
      id: target.user.id,
    });
    expect(
      await migrationOrm.em
        .getConnection()
        .execute('select roles from "user" where id = ?', [target.user.id]),
    ).toEqual([{ roles: ['admin'] }]);
  });

  it('returns ID-only payloads for administrative user writes and rejects relation selections before persistence', async () => {
    const administrator = await createAuthenticatedUser(
      'Payload Administrator',
    );
    const connection = migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [administrator.user.id],
    );
    const email = uniqueEmail('admin-payload');
    const create = (selection: string) =>
      gql(
        `mutation($input: CreateUserInput!) { createUser(input: $input) { ${selection} } }`,
        {
          cookies: administrator.cookies,
          variables: {
            input: {
              email,
              name: 'Created',
              password: 'correct-horse-battery-staple',
            },
          },
        },
      );
    const rejected = await create(
      'accounts(first: 1) { edges { node { id } } }',
    );
    expect(rejected.body.errors[0].message).toContain(
      'Cannot query field "accounts"',
    );
    expect(
      await connection.execute('select id from "user" where email = ?', [
        email,
      ]),
    ).toEqual([]);
    const created = await create('id');
    expectNoGraphQLErrors(created);
    const id = created.body.data.createUser.id as string;
    expect(created.body.data.createUser).toEqual({ id: expect.any(String) });
    const readUser = () =>
      connection.execute(
        'select name, roles, permissions, banned from "user" where id = ?',
        [id],
      );
    for (const [operation, inputType, input, expected] of [
      [
        'updateUser',
        'UpdateUserInput!',
        { name: 'Updated' },
        { name: 'Updated' },
      ],
      [
        'setUserRoles',
        'SetUserRolesInput!',
        { roles: ['USER'] },
        { roles: ['user'] },
      ],
      [
        'setUserPermissions',
        'SetUserPermissionsInput!',
        { permissions: ['USER__READ'] },
        { permissions: ['user:read'] },
      ],
      ['banUser', 'BanUserInput', { reason: 'Test ban' }, { banned: true }],
      ['unbanUser', null, null, { banned: false }],
    ] as const) {
      const mutate = (selection: string) =>
        gql(
          `mutation($id: ID!${inputType ? `, $input: ${inputType}` : ''}) { ${operation}(id: $id${inputType ? ', input: $input' : ''}) { ${selection} } }`,
          {
            cookies: administrator.cookies,
            variables: { id, ...(inputType ? { input } : {}) },
          },
        );
      const before = await readUser();
      const invalid = await mutate(
        'accounts(first: 1) { edges { node { id } } }',
      );
      expect(invalid.body.errors[0].message).toContain(
        'Cannot query field "accounts"',
      );
      expect(await readUser()).toEqual(before);
      const updated = await mutate('id');
      expectNoGraphQLErrors(updated);
      expect(updated.body.data[operation]).toEqual({ id });
      expect((await readUser())[0]).toMatchObject(expected);
    }
  });

  it.each(['session', 'apiKey'] as const)(
    'caps user grants for a restricted %s',
    async (authentication) => {
      const issuer = await createAuthenticatedUser('Restricted Grant Issuer');
      const permissions = [
        'user:read',
        'user:create',
        'user:set-roles',
        'user:set-permissions',
      ];
      const connection = migrationOrm.em.getConnection();
      await connection.execute(
        'update "user" set roles = ?, permissions = ? where id = ?',
        [
          authentication === 'apiKey' ? '{admin}' : '{}',
          `{${permissions.join(',')}}`,
          issuer.user.id,
        ],
      );
      const credentials =
        authentication === 'session'
          ? { cookies: issuer.cookies }
          : {
              bearerToken: (
                await createUserApiKey(issuer, {
                  name: 'Limited administration',
                  permissions: [
                    'USER__READ',
                    'USER__CREATE',
                    'USER__SET_ROLES',
                    'USER__SET_PERMISSIONS',
                  ],
                })
              ).apiKey,
            };
      const grant = (grantedPermissions: string[]) =>
        gql(
          `mutation ($id: ID!, $input: SetUserPermissionsInput!) {
      setUserPermissions(id: $id, input: $input) { id }
    }`,
          {
            ...credentials,
            variables: {
              id: issuer.user.id,
              input: { permissions: grantedPermissions },
            },
          },
        );
      for (const [permission, enumName] of [
        ['user:delete', 'USER__DELETE'],
        ['user:impersonate-admin', 'USER__IMPERSONATE_ADMIN'],
      ]) {
        const denied = await grant([enumName]);
        expect(denied.body.errors).toEqual([
          expect.objectContaining({
            message: `User permissions exceed issuer permissions: ${permission}`,
          }),
        ]);
      }
      const rolesDenied = await gql(
        `mutation ($id: ID!, $input: SetUserRolesInput!) {
      setUserRoles(id: $id, input: $input) { id }
    }`,
        {
          ...credentials,
          variables: { id: issuer.user.id, input: { roles: ['ADMIN'] } },
        },
      );
      expect(rolesDenied.body.errors[0].message).toContain(
        'User permissions exceed issuer permissions',
      );
      const email = uniqueEmail('Denied Grant');
      const createDenied = await gql(
        `mutation ($input: CreateUserInput!) { createUser(input: $input) { id } }`,
        {
          ...credentials,
          variables: {
            input: {
              name: 'Denied Grant',
              email,
              password: issuer.password,
              roles: ['ADMIN'],
            },
          },
        },
      );
      expect(createDenied.body.errors[0].message).toContain(
        'User permissions exceed issuer permissions',
      );
      expect(
        await connection.execute('select id from "user" where email = ?', [
          email,
        ]),
      ).toEqual([]);
      const [unchanged] = await connection.execute(
        'select roles, permissions from "user" where id = ?',
        [issuer.user.id],
      );
      expect(unchanged).toEqual({
        roles: authentication === 'apiKey' ? ['admin'] : [],
        permissions,
      });
      expectNoGraphQLErrors(await grant(['USER__READ']));
    },
  );

  it.each(['self', 'administrator'] as const)(
    'preserves ownerless workspaces and cascades owned API-key deletion through %s deletion',
    async (mode) => {
      const administrator = await createAuthenticatedUser(
        'Deletion Administrator',
      );
      const target = await createAuthenticatedUser('Deletion Target');
      await migrationOrm.em
        .getConnection()
        .execute(`update "user" set roles = array['admin'] where id = ?`, [
          administrator.user.id,
        ]);

      const workspace = await createWorkspace(target, 'Deletion Workspace');
      const personalKey = await createUserApiKey(target, {
        name: 'Deletion target key',
        permissions: ['WORKSPACE__UPDATE'],
      });

      const connection = migrationOrm.em.getConnection();
      await connection.execute(
        "insert into workspace_member (id, workspace_id, user_id, name, roles) values (?, ?, ?, ?, array['member'])",
        [uuidv7(), workspace.id, administrator.user.id, 'Retained member'],
      );
      const deletedKey = await createWorkspaceApiKey(target, workspace.id, {
        name: 'Deleted user member key',
        permissions: [],
      });
      const retainedKey = await createWorkspaceApiKey(target, workspace.id, {
        memberId: null,
        name: 'Retained service account key',
        permissions: ['WORKSPACE_SERVICE_ACCOUNT__READ'],
      });
      const deleted = await gql(
        mode === 'self'
          ? /* GraphQL */ `
              mutation {
                deleteCurrentUser {
                  success
                }
              }
            `
          : /* GraphQL */ `
              mutation DeleteUser($id: ID!) {
                deleteUser(id: $id) {
                  __typename
                  id
                }
              }
            `,
        {
          cookies: mode === 'self' ? target.cookies : administrator.cookies,
          variables: { id: target.user.id },
        },
      );
      expectNoGraphQLErrors(deleted);
      if (mode === 'self') {
        expect(deleted.body.data.deleteCurrentUser.success).toBe(true);
      } else {
        expect(deleted.body.data.deleteUser).toEqual({
          __typename: 'DeleteUserPayload',
          id: target.user.id,
        });
      }
      const [retained] = await connection.execute(
        'select name from workspace where id = ?',
        [workspace.id],
      );
      expect(retained).toEqual({
        name: 'Deletion Workspace',
      });
      expect(
        await connection.execute(
          `select user_id::text, roles from workspace_member where workspace_id = ? and type = 'USER'`,
          [workspace.id],
        ),
      ).toEqual([{ user_id: administrator.user.id, roles: ['member'] }]);
      expect(
        await connection.execute(
          "select k.id from api_key k join workspace_member m on m.id = k.owner_id where k.owner_type = 'workspace_member' and m.workspace_id = ?",
          [workspace.id],
        ),
      ).toEqual([{ id: retainedKey.entity.id }]);
      expect(
        await connection.execute('select id from api_key where id = ?', [
          deletedKey.entity.id,
        ]),
      ).toEqual([]);

      const [counts] = await migrationOrm.em.getConnection().execute<
        {
          accounts: number;
          api_keys: number;
          members: number;
          sessions: number;
          users: number;
        }[]
      >(
        /* SQL */ `
        select
          (select count(*)::int from "user" where id = ?) as users,
          (select count(*)::int from account where user_id = ?) as accounts,
          (select count(*)::int from session where user_id = ?) as sessions,
          (select count(*)::int from api_key where owner_type = 'user' and owner_id = ?) as api_keys,
          (select count(*)::int from workspace_member where user_id = ? and workspace_id = ?) as members
      `,
        [
          target.user.id,
          target.user.id,
          target.user.id,
          target.user.id,
          target.user.id,
          workspace.id,
        ],
      );
      expect(counts).toEqual({
        accounts: 0,
        api_keys: 0,
        members: 0,
        sessions: 0,
        users: 0,
      });
      for (const credential of [personalKey, deletedKey]) {
        const rejected = await gql('query { currentUser { id } }', {
          bearerToken: credential.apiKey,
          workspaceId: workspace.id,
        });
        expect(rejected.status).toBe(401);
      }
      expectNoGraphQLErrors(
        await gql('query { currentWorkspaceMember { id } }', {
          bearerToken: retainedKey.apiKey,
          workspaceId: workspace.id,
        }),
      );
    },
  );

  it('rejects permissions outside the configured owner catalogs', async () => {
    const administrator = await createAuthenticatedUser(
      'Permission Catalog Administrator',
    );
    const target = await createAuthenticatedUser('Permission Catalog Target');
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);

    const invalidUserPermission = await gql(
      /* GraphQL */ `
        mutation SetUserPermissions(
          $id: ID!
          $input: SetUserPermissionsInput!
        ) {
          setUserPermissions(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          id: target.user.id,
          input: { permissions: ['WORKSPACE__UPDATE'] },
        },
      },
    );
    expectGraphQLError(invalidUserPermission);

    const workspace = await createWorkspace(
      administrator,
      'Permission Catalog Workspace',
    );
    const currentWorkspaceMember = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        workspaceId: workspace.id,
      },
    );
    expectNoGraphQLErrors(currentWorkspaceMember);

    const invalidWorkspaceMemberPermission = await gql(
      /* GraphQL */ `
        mutation SetWorkspaceMemberPermissions(
          $id: ID!
          $input: SetWorkspaceMemberPermissionsInput!
        ) {
          setWorkspaceMemberPermissions(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          id: currentWorkspaceMember.body.data.currentWorkspaceMember.id,
          input: { permissions: ['USER__READ'] },
        },
        workspaceId: workspace.id,
      },
    );
    expectGraphQLError(invalidWorkspaceMemberPermission);

    const invalidWorkspaceMemberKey = await gql(
      /* GraphQL */ `
        mutation CreateApiKey($input: CreateWorkspaceApiKeyInput!) {
          createWorkspaceApiKey(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: {
          input: {
            name: 'Invalid workspace key',
            permissions: ['USER__READ'],
          },
        },
        workspaceId: workspace.id,
      },
    );
    expectGraphQLError(invalidWorkspaceMemberKey);

    const invalidUserKey = await gql(
      /* GraphQL */ `
        mutation CreateUserApiKey($input: CreateUserApiKeyInput!) {
          createUserApiKey(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: target.cookies,
        variables: {
          input: {
            name: 'Invalid user key',
            permissions: ['UNKNOWN__EXECUTE'],
          },
        },
      },
    );
    expectGraphQLError(invalidUserKey);
  });

  it('resolves User.sessions as application Session objects without exposing tokens', async () => {
    const administrator = await createAuthenticatedUser(
      'Session Administrator',
    );
    const target = await createAuthenticatedUser('Session Target');
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);
    const query = `query($id: ID!) { user(id: $id) { sessions(first: 100) { edges { node { __typename id current expiresAt ipAddress userAgent impersonatedById createdAt updatedAt } } } } }`;
    const listed = await gql(query, {
      cookies: administrator.cookies,
      variables: { id: target.user.id },
    });
    expectNoGraphQLErrors(listed);
    expect(listed.body.data.user.sessions.edges).toHaveLength(1);
    expect(listed.body.data.user.sessions.edges[0].node).toMatchObject({
      __typename: 'Session',
      current: false,
      impersonatedById: null,
    });
    const own = await gql(query, {
      cookies: administrator.cookies,
      variables: { id: administrator.user.id },
    });
    expectNoGraphQLErrors(own);
    expect(own.body.data.user.sessions.edges[0].node.current).toBe(true);
    const denied = await gql(
      'query { currentUser { sessions(first: 100) { edges { node { id } } } } }',
      {
        cookies: target.cookies,
      },
    );
    expectNoGraphQLErrors(denied);
    expect(denied.body.data.currentUser.sessions.edges).toHaveLength(1);
    const missingPageSize = await gql(
      'query { currentUser { sessions { edges { node { id } } } } }',
      { cookies: target.cookies },
    );
    expectGraphQLError(missingPageSize);
    expect(missingPageSize.body.errors[0].extensions.code).toBe(
      'BAD_USER_INPUT',
    );

    const credentials = await gql(
      'query { currentUser { sessions(first: 1) { edges { node { token } } } } }',
      {
        cookies: target.cookies,
      },
    );
    expectGraphQLError(credentials);
    expect(credentials.body.errors[0].extensions.code).toBe(
      'GRAPHQL_VALIDATION_FAILED',
    );
  });

  it('paginates users and own sessions with cursors, without returning expired or foreign sessions', async () => {
    const prefix = `Pagination${Date.now()}`;
    const owner = await createAuthenticatedUser(`${prefix} First`);
    const other = await createAuthenticatedUser(`${prefix} Second`);
    const admin = await createAuthenticatedUser('Connection Administrator');
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        admin.user.id,
      ]);
    const query = `query($after: String, $query: String) { users(first: 1, after: $after, query: $query) { edges { node { id } } pageInfo { hasNextPage endCursor } } }`;
    const first = await gql(query, {
      cookies: admin.cookies,
      variables: { query: prefix + '*' },
    });
    expectNoGraphQLErrors(first);
    expect(first.body.data.users.pageInfo.hasNextPage).toBe(true);
    const second = await gql(query, {
      cookies: admin.cookies,
      variables: {
        query: prefix + '*',
        after: first.body.data.users.pageInfo.endCursor,
      },
    });
    expectNoGraphQLErrors(second);
    expect(second.body.data.users.pageInfo.hasNextPage).toBe(false);
    expect(
      [
        first.body.data.users.edges[0].node.id,
        second.body.data.users.edges[0].node.id,
      ].sort(),
    ).toEqual([owner.user.id, other.user.id].sort());
    expectGraphQLError(await gql(query, { cookies: owner.cookies }));

    await signInWithEmail({ email: owner.email, password: owner.password });
    await migrationOrm.em
      .getConnection()
      .execute(
        `insert into session (id, token, user_id, expires_at) values (gen_random_uuid(), ?, ?, now() - interval '1 day')`,
        [`expired-${prefix}`, owner.user.id],
      );
    const sessions = `query($after: String) { currentUser { sessions(first: 1, after: $after) { edges { node { id current } } pageInfo { hasNextPage endCursor } } accounts(first: 20) { edges { node { id } } } } }`;
    const sessionFirst = await gql(sessions, { cookies: owner.cookies });
    expectNoGraphQLErrors(sessionFirst);
    const connection = sessionFirst.body.data.currentUser.sessions;
    expect(connection.pageInfo.hasNextPage).toBe(true);
    const sessionNext = await gql(sessions, {
      cookies: owner.cookies,
      variables: { after: connection.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(sessionNext);
    expect(
      sessionNext.body.data.currentUser.sessions.pageInfo.hasNextPage,
    ).toBe(false);
    expect(
      sessionNext.body.data.currentUser.sessions.edges[0].node.id,
    ).not.toBe(connection.edges[0].node.id);
    const secret = await gql(
      'query { currentUser { accounts(first: 20) { edges { node { password accessToken refreshToken idToken } } } } }',
      { cookies: owner.cookies },
    );
    expectGraphQLError(secret);
    expect(secret.body.errors[0].extensions.code).toBe(
      'GRAPHQL_VALIDATION_FAILED',
    );
  });

  it('paginates account bindings without exposing another user or accepting API keys', async () => {
    const owner = await createAuthenticatedUser('Account pagination owner');
    const other = await createAuthenticatedUser('Other account owner');
    const connection = migrationOrm.em.getConnection();
    for (const provider of ['test-a', 'test-b']) {
      await connection.execute(
        `insert into account (id, account_id, issuer, provider_id, user_id, access_token, refresh_token, id_token) values (gen_random_uuid(), ?, ?, ?, ?, 'private-access', 'private-refresh', 'private-id')`,
        [provider, provider, provider, owner.user.id],
      );
    }
    const query = `query($after: String, $before: String, $first: Int, $last: Int, $filter: AccountFilter) {
      currentUser { accounts(first: $first, last: $last, after: $after, before: $before, filter: $filter) {
        edges { node { id providerId } } pageInfo { hasNextPage endCursor startCursor }
      } }
    }`;
    const first = await gql(query, {
      cookies: owner.cookies,
      variables: { first: 2 },
    });
    expectNoGraphQLErrors(first);
    const page = first.body.data.currentUser.accounts;
    expect(page.edges).toHaveLength(2);
    expect(page.pageInfo.hasNextPage).toBe(true);
    const second = await gql(query, {
      cookies: owner.cookies,
      variables: { first: 2, after: page.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(second);
    const nextPage = second.body.data.currentUser.accounts;
    expect(nextPage.pageInfo.hasNextPage).toBe(false);
    expect(
      [...page.edges, ...nextPage.edges]
        .map(({ node }: { node: { providerId: string } }) => node.providerId)
        .sort(),
    ).toEqual(['credential', 'test-a', 'test-b']);
    const previous = await gql(query, {
      cookies: owner.cookies,
      variables: { last: 2, before: nextPage.pageInfo.startCursor },
    });
    expectNoGraphQLErrors(previous);
    expect(previous.body.data.currentUser.accounts.edges).toEqual(page.edges);
    await connection.execute(
      `insert into account (id, account_id, issuer, provider_id, user_id) values (gen_random_uuid(), 'foreign-only', 'foreign-only', 'foreign-only', ?)`,
      [other.user.id],
    );
    const filtered = await gql(query, {
      cookies: owner.cookies,
      variables: {
        first: 10,
        filter: { provider_id: { $eq: 'foreign-only' } },
      },
    });
    expectNoGraphQLErrors(filtered);
    expect(filtered.body.data.currentUser.accounts.edges).toHaveLength(0);
    const key = await createUserApiKey(owner, {
      name: 'No account access',
      permissions: [],
    });
    expectGraphQLError(
      await gql(query, { bearerToken: key.apiKey, variables: { first: 10 } }),
    );
    const anonymous = await gql(query, { variables: { first: 10 } });
    expectNoGraphQLErrors(anonymous);
    expect(anonymous.body.data.currentUser).toBeNull();
    expectGraphQLError(
      await gql(
        'query($id: ID!) { user(id: $id) { accounts(first: 10) { edges { node { id } } } } }',
        {
          cookies: owner.cookies,
          variables: { id: other.user.id },
        },
      ),
    );
  });

  it('starts and stops administrator impersonation with signed session cookies', async () => {
    const administrator = await createAuthenticatedUser(
      'Impersonation Administrator',
    );
    const target = await createAuthenticatedUser('Impersonation Target');
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        target.user.id,
      ]);

    const restrictedKey = await createUserApiKey(administrator, {
      name: 'Restricted impersonation key',
      permissions: ['USER__IMPERSONATE'],
    });
    const rejectedAdminImpersonation = await gql(
      /* GraphQL */ `
        mutation ImpersonateUser($id: ID!) {
          impersonateUser(id: $id) {
            id
            accounts(first: 20) {
              edges {
                node {
                  id
                }
              }
            }
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                }
              }
            }
          }
        }
      `,
      {
        bearerToken: restrictedKey.apiKey,
        variables: { id: target.user.id },
      },
    );

    expectGraphQLError(rejectedAdminImpersonation);

    const started = await gql(
      /* GraphQL */ `
        mutation ImpersonateUser($id: ID!) {
          impersonateUser(id: $id) {
            id
            accounts(first: 20) {
              edges {
                node {
                  id
                }
              }
            }
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                }
              }
            }
          }
        }
      `,
      {
        cookies: administrator.cookies,
        variables: { id: target.user.id },
      },
    );
    const impersonationCookies = collectSetCookies(started);

    expectNoGraphQLErrors(started);
    expect(started.body.data.impersonateUser.id).toBe(target.user.id);
    expect(started.body.data.impersonateUser.accounts.edges).toHaveLength(1);
    expect(
      started.body.data.impersonateUser.sessions.edges.some(
        ({ node }: { node: { current: boolean } }) => node.current,
      ),
    ).toBe(true);
    expect(impersonationCookies).toEqual(
      expect.arrayContaining([
        expect.stringContaining('better-auth.session_token='),
      ]),
    );

    const impersonated = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
          currentSession {
            impersonatedById
          }
        }
      `,
      { cookies: impersonationCookies },
    );

    expectNoGraphQLErrors(impersonated);
    expect(impersonated.body.data).toEqual({
      currentUser: { id: target.user.id },
      currentSession: { impersonatedById: administrator.user.id },
    });

    const visibleImpersonator = await gql(
      'query { currentSession { impersonatedBy { id name email } } }',
      { cookies: impersonationCookies },
    );
    expectNoGraphQLErrors(visibleImpersonator);
    expect(visibleImpersonator.body.data.currentSession.impersonatedBy.id).toBe(
      administrator.user.id,
    );
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['user'] where id = ?`, [
        target.user.id,
      ]);
    const privateImpersonator = await gql(
      'query { currentSession { impersonatedBy { id name email } } }',
      { cookies: impersonationCookies },
    );
    expectGraphQLError(privateImpersonator);
    expect(
      privateImpersonator.body.data.currentSession.impersonatedBy,
    ).toBeNull();
    expect(privateImpersonator.body.errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );

    const stopped = await gql(
      /* GraphQL */ `
        mutation {
          stopImpersonating {
            id
            accounts(first: 20) {
              edges {
                node {
                  id
                }
              }
            }
            sessions(first: 100) {
              edges {
                node {
                  id
                  current
                }
              }
            }
          }
        }
      `,
      { cookies: impersonationCookies },
    );
    const restoredCookies = collectSetCookies(stopped);

    expectNoGraphQLErrors(stopped);
    expect(stopped.body.data.stopImpersonating.id).toBe(administrator.user.id);
    expect(stopped.body.data.stopImpersonating.accounts.edges).toHaveLength(1);
    expect(
      stopped.body.data.stopImpersonating.sessions.edges.some(
        ({ node }: { node: { current: boolean } }) => node.current,
      ),
    ).toBe(true);

    const restored = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
          currentSession {
            impersonatedById
          }
        }
      `,
      { cookies: restoredCookies },
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data).toEqual({
      currentUser: { id: administrator.user.id },
      currentSession: { impersonatedById: null },
    });
    const expiredIdentity = await gql('query { currentUser { id } }', {
      cookies: impersonationCookies,
    });
    expectNoGraphQLErrors(expiredIdentity);
    expect(expiredIdentity.body.data.currentUser).toBeNull();
  });

  it('commits impersonation revocation before rejecting restoration of a banned administrator', async () => {
    const administrator = await createAuthenticatedUser('Banned Impersonator');
    const target = await createAuthenticatedUser('Restoration Target');
    const connection = migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [administrator.user.id],
    );
    const started = await gql(
      'mutation($id: ID!) { impersonateUser(id: $id) { id } }',
      {
        cookies: administrator.cookies,
        variables: { id: target.user.id },
      },
    );
    expectNoGraphQLErrors(started);
    const cookies = collectSetCookies(started);
    const readSessions = () =>
      connection.execute(
        'select id from session where impersonated_by_id = ?',
        [administrator.user.id],
      );
    expect(await readSessions()).toHaveLength(1);
    await connection.execute(
      'update "user" set banned = true, ban_expires_at = null where id = ?',
      [administrator.user.id],
    );
    const stopped = await gql(
      'mutation($name: String!) { stopImpersonating { id } createWorkspace(input: { name: $name, slug: "after-impersonation" }) { id } }',
      {
        cookies,
        variables: { name: `Revoked restoration ${target.user.id}` },
      },
    );
    expect(stopped.body.errors).toEqual([
      expect.objectContaining({
        message: 'Banned administrators cannot restore their session',
      }),
      expect.objectContaining({
        path: ['createWorkspace'],
        extensions: expect.objectContaining({ code: 'UNAUTHORIZED' }),
      }),
    ]);
    expect(
      await connection.execute('select id from workspace where name = ?', [
        `Revoked restoration ${target.user.id}`,
      ]),
    ).toEqual([]);
    expect(await readSessions()).toEqual([]);
    const expiredIdentity = await gql('query { currentUser { id } }', {
      cookies,
    });
    expectNoGraphQLErrors(expiredIdentity);
    expect(expiredIdentity.body.data.currentUser).toBeNull();
    expectNoGraphQLErrors(
      await gql('query { currentUser { id } }', { cookies: target.cookies }),
    );
  });

  it('revokes administrator impersonation sessions without revoking the target user sessions', async () => {
    const administrator = await createAuthenticatedUser(
      'Revoked Administrator',
    );
    const target = await createAuthenticatedUser('Impersonated User');
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        administrator.user.id,
      ]);

    const started = await gql(
      /* GraphQL */ `
        mutation ImpersonateUser($id: ID!) {
          impersonateUser(id: $id) {
            id
          }
        }
      `,
      { cookies: administrator.cookies, variables: { id: target.user.id } },
    );
    expectNoGraphQLErrors(started);
    const impersonationCookies = collectSetCookies(started);

    const revoked = await gql(
      /* GraphQL */ `
        mutation RevokeUserSessions($userId: ID!) {
          revokeUserSessions(userId: $userId)
        }
      `,
      {
        cookies: administrator.cookies,
        variables: { userId: administrator.user.id },
      },
    );
    expectNoGraphQLErrors(revoked);
    expect(revoked.body.data.revokeUserSessions).toBe(true);

    const restored = await gql(
      /* GraphQL */ `
        mutation {
          stopImpersonating {
            id
          }
        }
      `,
      { cookies: impersonationCookies },
    );
    expect(restored.body.errors).toEqual([
      expect.objectContaining({
        extensions: expect.objectContaining({ code: 'UNAUTHORIZED' }),
      }),
    ]);
    expect(
      collectRawSetCookies(restored).some((cookie) =>
        /session_token=[^;]/.test(cookie),
      ),
    ).toBe(false);

    for (const cookies of [administrator.cookies, impersonationCookies]) {
      const rejected = await gql(
        /* GraphQL */ `
          query {
            currentUser {
              id
            }
          }
        `,
        { cookies },
      );
      expectNoGraphQLErrors(rejected);
      expect(rejected.body.data.currentUser).toBeNull();
    }

    const unaffected = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
        }
      `,
      { cookies: target.cookies },
    );
    expectNoGraphQLErrors(unaffected);
    expect(unaffected.body.data.currentUser.id).toBe(target.user.id);
    const sessions = await migrationOrm.em
      .getConnection()
      .execute(
        'select id from session where user_id = ? or impersonated_by_id = ?',
        [administrator.user.id, administrator.user.id],
      );
    expect(sessions).toEqual([]);
  });

  it('uses the replacement password-change session in subsequent mutation fields', async () => {
    const administrator = await createAuthenticatedUser(
      'Rotation administrator',
    );
    const user = await createAuthenticatedUser('Password rotation user');
    const connection = migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [administrator.user.id],
    );
    const impersonated = await gql(
      'mutation($id: ID!) { impersonateUser(id: $id) { id } }',
      { cookies: administrator.cookies, variables: { id: user.user.id } },
    );
    expectNoGraphQLErrors(impersonated);
    const impersonatedCookies = collectSetCookies(impersonated);
    const oldSessions = await connection.execute<{ id: string }[]>(
      'select id from session where user_id = ?',
      [user.user.id],
    );
    expect(oldSessions).toHaveLength(2);
    const response = await gql(
      `mutation($input: AuthChangePasswordInput!) {
        changeCurrentUserPassword(input: $input) { token }
        stopImpersonating { id }
        createWorkspace(input: { name: "Rotated identity workspace", slug: "rotated-identity-workspace" }) { id }
      }`,
      {
        cookies: impersonatedCookies,
        variables: {
          input: {
            currentPassword: user.password,
            newPassword: 'replacement-session-password',
            revokeOtherSessions: true,
          },
        },
      },
    );
    expectNoGraphQLErrors(response);
    const sessions = await connection.execute<{ id: string; token: string }[]>(
      'select id, token from session where user_id = ?',
      [user.user.id],
    );
    expect(sessions).toHaveLength(1);
    const [replacement] = sessions;
    expect(oldSessions.map(({ id }) => id)).not.toContain(replacement.id);
    expect(response.body.data.changeCurrentUserPassword.token).toBe(
      replacement.token,
    );
    // The replacement is a normal session, not the revoked impersonation session.
    expect(response.body.data.stopImpersonating).toBeNull();
    expect(
      await connection.execute(
        'select user_id from workspace_member where workspace_id = ?',
        [response.body.data.createWorkspace.id],
      ),
    ).toEqual([{ user_id: user.user.id }]);
    const current = await gql('query { currentSession { id current } }', {
      cookies: collectSetCookies(response),
    });
    expectNoGraphQLErrors(current);
    expect(current.body.data.currentSession).toEqual({
      id: replacement.id,
      current: true,
    });
    for (const cookies of [user.cookies, impersonatedCookies]) {
      expectGraphQLError(
        await gql('query { currentSession { id } }', { cookies }),
      );
    }
  });

  it.each([
    'delete',
    'ban',
    'revoke-one',
    'revoke-all',
    'admin-delete',
    'admin-revoke-one',
    'admin-revoke-all',
  ] as const)(
    'clears the original request identity after self %s',
    async (action) => {
      const user = await createAuthenticatedUser('Revoked administrator');
      const connection = migrationOrm.em.getConnection();
      await connection.execute(
        `update "user" set roles = array['admin'] where id = ?`,
        [user.user.id],
      );
      const [session] = await connection.execute<{ id: string }[]>(
        'select id from session where user_id = ?',
        [user.user.id],
      );
      const operation = {
        delete: 'deleteCurrentUser { success }',
        ban: `banUser(id: "${user.user.id}") { id }`,
        'revoke-one': `revokeCurrentUserSession(id: "${session.id}")`,
        'revoke-all': 'revokeCurrentUserSessions',
        'admin-delete': `deleteUser(id: "${user.user.id}") { id }`,
        'admin-revoke-one': `revokeSession(userId: "${user.user.id}", id: "${session.id}")`,
        'admin-revoke-all': `revokeUserSessions(userId: "${user.user.id}")`,
      }[action];
      const email = uniqueEmail('Must not be created');
      const response = await gql(
        `mutation($email: String!) {
        first: ${operation}
        second: createUser(input: { name: "Denied", email: $email, password: "long-enough-password" }) { id }
      }`,
        { cookies: user.cookies, variables: { email } },
      );
      expectGraphQLError(response);
      expect(
        await connection.execute('select id from session where id = ?', [
          session.id,
        ]),
      ).toEqual([]);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ['second'],
            extensions: expect.objectContaining({ code: 'UNAUTHORIZED' }),
          }),
        ]),
      );
      expect(
        await connection.execute('select id from "user" where email = ?', [
          email,
        ]),
      ).toEqual([]);
    },
  );

  it.each(['user', 'workspace'] as const)(
    'revokes stale authorization after changing the authenticating %s key',
    async (scope) => {
      for (const action of ['permissions', 'revoke'] as const) {
        const owner = await createAuthenticatedUser('Key authorization owner');
        const workspace = await createWorkspace(
          owner,
          'Retained key workspace',
        );
        const input = {
          name: 'Active key',
          permissions: [
            scope === 'user'
              ? 'USER_API_KEY__WRITE'
              : 'WORKSPACE_API_KEY__WRITE',
            'WORKSPACE__DELETE',
          ],
        };
        const key =
          scope === 'user'
            ? await createUserApiKey(owner, input)
            : await createWorkspaceApiKey(owner, workspace.id, input);
        const suffix = scope === 'user' ? 'UserApiKey' : 'WorkspaceApiKey';
        const first =
          action === 'revoke'
            ? `revoke${suffix}(id: $keyId)`
            : `update${suffix}(id: $keyId, input: { permissions: [${input.permissions[0]}] })`;
        const response = await gql(
          `mutation ($keyId: ID!, $id: ID!) { first: ${first} { id } deleteWorkspace(id: $id) { id } }`,
          {
            bearerToken: key.apiKey,
            workspaceId: workspace.id,
            variables: { keyId: key.entity.id, id: workspace.id },
          },
        );
        expectGraphQLError(response);
        expect(response.body.errors[0].path).toEqual(['deleteWorkspace']);
        expect(response.body.errors[0].extensions.code).toBe(
          action === 'permissions' ? 'FORBIDDEN' : 'UNAUTHORIZED',
        );
        expect(
          await migrationOrm.em.execute(
            'select id from workspace where id = ?',
            [workspace.id],
          ),
        ).toEqual([{ id: workspace.id }]);
        const table = 'api_key';
        const rows = await migrationOrm.em.execute(
          `select revoked_at, permissions, last_used_at, last_modified_at from ${table} where id = ?`,
          [key.entity.id],
        );
        expect(rows[0].last_modified_at).not.toBeNull();
        if (action === 'revoke') {
          expect(rows[0].revoked_at).not.toBeNull();
          expect(rows[0].last_used_at).not.toBeNull();
        } else {
          expect(rows[0].permissions).toEqual([
            scope === 'user' ? 'user-api-key:write' : 'workspace-api-key:write',
          ]);
        }
      }
    },
  );

  it.each(['impersonate', 'user-sign-in', 'workspace-sign-in'] as const)(
    'records the original API key after %s replaces its identity',
    async (operation) => {
      const owner = await createAuthenticatedUser('Original key owner');
      const target = await createAuthenticatedUser('Replacement identity');
      const connection = migrationOrm.em.getConnection();
      await connection.execute(
        `update "user" set roles = array['admin'] where id = ?`,
        [owner.user.id],
      );
      const workspace = await createWorkspace(owner, 'Usage scope');
      const memberKey = operation === 'workspace-sign-in';
      const key = memberKey
        ? await createWorkspaceApiKey(owner, workspace.id, {
            name: 'Switch key',
            permissions: [],
          })
        : await createUserApiKey(owner, {
            name: 'Switch key',
            permissions: ['USER__IMPERSONATE'],
          });
      const table = 'api_key';
      expect(
        await connection.execute(
          `select last_used_at from ${table} where id = ?`,
          [key.entity.id],
        ),
      ).toEqual([{ last_used_at: null }]);
      const response = await gql(
        operation === 'impersonate'
          ? 'mutation($id: ID!) { impersonateUser(id: $id) { id } }'
          : 'mutation($input: AuthSignInInput!) { signIn(input: $input) { user { id } } }',
        {
          bearerToken: key.apiKey,
          workspaceId: memberKey ? workspace.id : undefined,
          variables:
            operation === 'impersonate'
              ? { id: target.user.id }
              : { input: { email: target.email, password: target.password } },
        },
      );
      expectNoGraphQLErrors(response);
      expect(
        operation === 'impersonate'
          ? response.body.data.impersonateUser.id
          : response.body.data.signIn.user.id,
      ).toBe(target.user.id);
      const [stored] = await connection.execute<
        { last_used_at: Date | null }[]
      >(`select last_used_at from ${table} where id = ?`, [key.entity.id]);
      expect(stored.last_used_at).not.toBeNull();
      const current = await gql(
        'query { currentUser { id } selectedWorkspace { id } }',
        { cookies: collectSetCookies(response) },
      );
      expectNoGraphQLErrors(current);
      expect(current.body.data).toEqual({
        currentUser: { id: target.user.id },
        selectedWorkspace: null,
      });
    },
  );

  it('records the last API-key use when its owner bans itself', async () => {
    const user = await createAuthenticatedUser('Self-banning key owner');
    const connection = migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [user.user.id],
    );
    const key = await createUserApiKey(user, {
      name: 'Ban key',
      permissions: ['USER__BAN'],
    });
    expect(
      await connection.execute(
        'select last_used_at from api_key where id = ?',
        [key.entity.id],
      ),
    ).toEqual([{ last_used_at: null }]);
    const response = await gql(
      'mutation($id: ID!) { banUser(id: $id) { id } }',
      {
        bearerToken: key.apiKey,
        variables: { id: user.user.id },
      },
    );
    expectNoGraphQLErrors(response);
    const [stored] = await connection.execute<{ last_used_at: Date | null }[]>(
      'select last_used_at from api_key where id = ?',
      [key.entity.id],
    );
    expect(stored.last_used_at).not.toBeNull();
    expect(
      await connection.execute('select id from session where user_id = ?', [
        user.user.id,
      ]),
    ).toEqual([]);
    const rejected = await gql('query { currentUser { id } }', {
      bearerToken: key.apiKey,
    });
    expect(rejected.status).toBe(401);
    expect(rejected.body.message).toBe('Invalid API key');
  });

  it('clears authentication after signing out before the next mutation', async () => {
    const owner = await createAuthenticatedUser('Signing out owner');
    const response = await gql(
      'mutation { signOut createWorkspace(input: { name: "Must not exist", slug: "must-not-exist" }) { id } }',
      { cookies: owner.cookies },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['createWorkspace']);
    expect(response.body.errors[0].extensions.code).toBe('UNAUTHORIZED');
    expect(
      await migrationOrm.em.execute(
        'select id from session where user_id = ?',
        [owner.user.id],
      ),
    ).toEqual([]);
    expect(
      await migrationOrm.em.execute('select id from workspace where name = ?', [
        'Must not exist',
      ]),
    ).toEqual([]);
  });

  it('uses the refreshed profile in a subsequent workspace creation', async () => {
    const owner = await createAuthenticatedUser('Original profile');
    const response = await gql(
      'mutation { updateCurrentUser(input: { name: "Updated profile" }) createWorkspace(input: { name: "Updated member profile", slug: "updated-member-profile" }) { id } }',
      { cookies: owner.cookies },
    );
    expectNoGraphQLErrors(response);
    expect(
      await migrationOrm.em.execute(
        'select name from workspace_member where user_id = ? and workspace_id = ?',
        [owner.user.id, response.body.data.createWorkspace.id],
      ),
    ).toEqual([{ name: 'Updated profile' }]);
  });

  it('rejects disabling the current member without changing their profile or workspace access', async () => {
    const owner = await createAuthenticatedUser('Active member');
    const workspace = await createWorkspace(owner, 'Retained workspace');
    const [member] = await migrationOrm.em.execute<
      { id: string; name: string }[]
    >(
      'select id, name from workspace_member where user_id = ? and workspace_id = ?',
      [owner.user.id, workspace.id],
    );
    const options = {
      cookies: owner.cookies,
      workspaceId: workspace.id,
    };
    const response = await gql(
      'mutation ($id: ID!) { updateWorkspaceMember(id: $id, input: { status: DISABLED, name: "Must not change" }) { id } }',
      {
        ...options,
        variables: { id: member.id },
      },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['updateWorkspaceMember']);
    expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      await migrationOrm.em.execute(
        'select name, status from workspace_member where id = ?',
        [member.id],
      ),
    ).toEqual([{ name: member.name, status: 'ACTIVE' }]);

    const current = await gql(
      'query { selectedWorkspace { id } currentWorkspaceMember { id name status } }',
      options,
    );
    expectNoGraphQLErrors(current);
    expect(current.body.data).toEqual({
      selectedWorkspace: { id: workspace.id },
      currentWorkspaceMember: { ...member, status: 'ACTIVE' },
    });
  });

  it.each(['roles', 'permissions'] as const)(
    'refreshes workspace authorization after changing own %s between serial mutations',
    async (field) => {
      const owner = await createAuthenticatedUser('Demoting member');
      const workspace = await createWorkspace(owner, 'Demotion workspace');
      const [member] = await migrationOrm.em.execute<{ id: string }[]>(
        'select id from workspace_member where user_id = ? and workspace_id = ?',
        [owner.user.id, workspace.id],
      );
      if (field === 'permissions') {
        await migrationOrm.em.execute(
          `update workspace_member set roles = array['member'], permissions = array['workspace-member:set-permissions', 'workspace:delete'] where id = ?`,
          [member.id],
        );
      }
      const first =
        field === 'roles'
          ? 'setWorkspaceMemberRoles(id: $memberId, input: { roles: [MEMBER] })'
          : 'setWorkspaceMemberPermissions(id: $memberId, input: { permissions: [] })';
      const response = await gql(
        `mutation ($memberId: ID!, $id: ID!) { first: ${first} { id } deleteWorkspace(id: $id) { id } }`,
        {
          cookies: owner.cookies,
          workspaceId: workspace.id,
          variables: { memberId: member.id, id: workspace.id },
        },
      );
      expectGraphQLError(response);
      expect(response.body.errors[0].path).toEqual(['deleteWorkspace']);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      expect(
        await migrationOrm.em.execute('select id from workspace where id = ?', [
          workspace.id,
        ]),
      ).toEqual([{ id: workspace.id }]);
      const [updated] = await migrationOrm.em.execute(
        'select roles, permissions, status from workspace_member where id = ?',
        [member.id],
      );
      expect(updated[field]).toEqual(field === 'roles' ? ['member'] : []);
    },
  );

  it.each(['roles', 'permissions'] as const)(
    'refreshes user authorization after changing own %s between serial mutations',
    async (field) => {
      const user = await createAuthenticatedUser('Demoting administrator');
      await migrationOrm.em.execute(
        field === 'roles'
          ? `update "user" set roles = array['admin'] where id = ?`
          : `update "user" set permissions = array['user:set-permissions'] where id = ?`,
        [user.user.id],
      );
      const first =
        field === 'roles'
          ? 'setUserRoles(id: $id, input: { roles: [USER] })'
          : 'setUserPermissions(id: $id, input: { permissions: [] })';
      const response = await gql(
        `mutation ($id: ID!) { first: ${first} { id } second: setUserPermissions(id: $id, input: { permissions: [] }) { id } }`,
        { cookies: user.cookies, variables: { id: user.user.id } },
      );
      expectGraphQLError(response);
      expect(response.body.errors[0].path).toEqual(['second']);
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
      const [updated] = await migrationOrm.em.execute(
        'select roles, permissions from "user" where id = ?',
        [user.user.id],
      );
      expect(updated[field]).toEqual(field === 'roles' ? ['user'] : []);
    },
  );

  it('checks whether normalized workspace slugs exist', async () => {
    const owner = await createAuthenticatedUser('Slug owner');
    const query = `query ($slug: String!) { workspaceExists(slug: $slug) }`;
    const options = {
      cookies: owner.cookies,
      variables: { slug: ' example-slug ' },
    };
    const before = await gql(query, options);
    expectNoGraphQLErrors(before);
    expect(before.body.data.workspaceExists).toBe(false);
    expect(before.body.extensions.cost).toMatchObject({
      requestedQueryCost: 1,
      actualQueryCost: 1,
    });
    await createWorkspace(owner, 'Availability example', 'example-slug');
    const after = await gql(query, options);
    expectNoGraphQLErrors(after);
    expect(after.body.data.workspaceExists).toBe(true);
    const privateCheck = await gql('{ workspaceExists(slug: "example-slug") }');
    expectGraphQLError(privateCheck);
    expect(privateCheck.body.errors[0].extensions.code).toBe('UNAUTHORIZED');
    for (const slug of ['ab', 'Example-Slug']) {
      const result = await gql(query, { ...options, variables: { slug } });
      expectGraphQLError(result);
      expect(result.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    }
  });

  it('requires a unique workspace slug and keeps slug lookups scoped to members', async () => {
    const owner = await createAuthenticatedUser('Slug owner');
    const stranger = await createAuthenticatedUser('Slug outsider');
    const slug = 'acme-2';
    const workspace = await createWorkspace(
      owner,
      'Acme workspace',
      ' acme-2 ',
    );
    const lookup = `query ($id: ID!, $slug: String!) {
      byId: workspace(id: $id) { id slug }
      bySlug: workspace(slug: $slug) { id slug }
      currentWorkspace { id slug }
    }`;
    const variables = { id: workspace.id, slug };
    const expectedWorkspace = { id: workspace.id, slug };
    for (const workspaceId of [workspace.id, slug]) {
      for (const source of ['header', 'cookie']) {
        const result = await gql(lookup, {
          variables,
          ...(source === 'header'
            ? { cookies: owner.cookies, workspaceId }
            : { cookies: [...owner.cookies, `workspace=${workspaceId}`] }),
        });
        expectNoGraphQLErrors(result);
        expect(result.body.data).toEqual({
          byId: expectedWorkspace,
          bySlug: expectedWorkspace,
          currentWorkspace: expectedWorkspace,
        });
      }
    }
    const hidden = await gql(lookup, {
      cookies: [...stranger.cookies, `workspace=${slug}`],
      variables,
    });
    expectNoGraphQLErrors(hidden);
    expect(hidden.body.data).toEqual({
      byId: null,
      bySlug: null,
      currentWorkspace: null,
    });

    const invalidHeader = await gql('{ currentWorkspace { id } }', {
      cookies: owner.cookies,
      workspaceId: 'ACME-2',
    });
    expect(invalidHeader.status).toBe(400);
    expect(invalidHeader.body.message).toBe('Invalid workspace slug');

    for (const query of [
      '{ workspace { id } }',
      '{ workspace(id: "1", slug: "acme-2") { id } }',
      '{ workspace(slug: "ACME-2") { id } }',
    ]) {
      const invalidLookup = await gql(query, { cookies: owner.cookies });
      expectGraphQLError(invalidLookup);
      expect(invalidLookup.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    }

    const create =
      'mutation ($input: CreateWorkspaceInput!) { createWorkspace(input: $input) { id } }';
    for (const input of [{ name: 'Null slug', slug: null }]) {
      const rejected = await gql(create, {
        cookies: owner.cookies,
        variables: { input },
      });
      expectGraphQLError(rejected);
      expect(rejected.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
    const duplicate = await gql(create, {
      cookies: stranger.cookies,
      variables: { input: { name: 'Duplicate', slug } },
    });
    expectGraphQLError(duplicate);
    expect(duplicate.body.errors[0].extensions.code).toBe('CONFLICT');
    for (const invalidSlug of ['42', 'ACME-2']) {
      const invalid = await gql(create, {
        cookies: owner.cookies,
        variables: { input: { name: 'Invalid', slug: invalidSlug } },
      });
      expectGraphQLError(invalid);
      expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
  });

  it('generates workspace slugs and allows authorized renames without changing workspace identity', async () => {
    const owner = await createAuthenticatedUser('Generated slug owner');
    const create =
      'mutation { createWorkspace(input: { name: "Generated slug" }) { id } }';
    const created = await gql(create, { cookies: owner.cookies });
    expectNoGraphQLErrors(created);
    const id = created.body.data.createWorkspace.id;
    const read = () =>
      gql('query($id: ID!) { workspace(id: $id) { id name slug } }', {
        cookies: owner.cookies,
        variables: { id },
      });
    const initial = (await read()).body.data.workspace;
    expect(initial.slug).toMatch(/^[a-z][a-z0-9]{29}$/);
    const other = await createWorkspace(
      owner,
      'Occupied slug',
      'occupied-slug',
    );
    const rename = (slug: string | null, name?: string) =>
      gql(
        'mutation($id: ID!, $input: UpdateWorkspaceInput!) { updateWorkspace(id: $id, input: $input) { id } }',
        {
          cookies: owner.cookies,
          workspaceId: id,
          variables: { id, input: { slug, ...(name ? { name } : {}) } },
        },
      );
    for (const slug of [null, 'UPPERCASE', 'ab']) {
      const invalid = await rename(slug);
      expectGraphQLError(invalid);
      expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    }
    const duplicate = await rename('occupied-slug', 'Must not be saved');
    expectGraphQLError(duplicate);
    expect(duplicate.body.errors[0].extensions.code).toBe('CONFLICT');
    expect((await read()).body.data.workspace).toEqual(initial);
    expectNoGraphQLErrors(await rename(' renamed-workspace '));
    const selected = await gql(
      '{ selectedWorkspace { id slug } currentWorkspace { id } }',
      { cookies: owner.cookies, workspaceId: 'renamed-workspace' },
    );
    expectNoGraphQLErrors(selected);
    expect(selected.body.data).toEqual({
      selectedWorkspace: { id, slug: 'renamed-workspace' },
      currentWorkspace: { id },
    });
    const old = await gql('{ selectedWorkspace { id } }', {
      cookies: owner.cookies,
      workspaceId: initial.slug,
    });
    expectNoGraphQLErrors(old);
    expect(old.body.data.selectedWorkspace).toBeNull();
    const stranger = await createAuthenticatedUser('Rename outsider');
    const denied = await gql(
      'mutation($id: ID!) { updateWorkspace(id: $id, input: { slug: "stolen-slug" }) { id } }',
      { cookies: stranger.cookies, workspaceId: id, variables: { id } },
    );
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(other.id).not.toBe(id);
  });

  it('requires manage on the owner type for custom field definitions', async () => {
    const owner = await createAuthenticatedUser('Field administrator');
    const workspace = await createWorkspace(owner, 'Field permissions');
    const member = await createAuthenticatedUser('Field editor');
    await addWorkspaceMember(owner, workspace.id, member.email);
    const ownerScope = { workspaceId: workspace.id, cookies: owner.cookies };
    const memberScope = { workspaceId: workspace.id, cookies: member.cookies };
    const issueManager = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Issue manager',
      memberId: null,
      permissions: ['ISSUE__MANAGE'],
    });
    const issueScope = {
      workspaceId: workspace.id,
      bearerToken: issueManager.apiKey,
    };
    const create = `mutation($type: CustomFieldOwnerType!) {
      createCustomFieldDefinition(input: {ownerType: $type, key: "size", name: "Size", type: TEXT}) { id }
    }`;
    const update = `mutation($id: ID!) {
      updateCustomFieldDefinition(input: {id: $id, name: "New size"}) { id }
    }`;
    const remove =
      'mutation($id: ID!) { deleteCustomFieldDefinition(id: $id) }';
    for (const [scope, type] of [
      [memberScope, 'ISSUE'],
      [issueScope, 'PROJECT'],
    ] as const) {
      const denied = await gql(create, { ...scope, variables: { type } });
      expect(denied.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
    }

    const issue = await gql(create, {
      ...issueScope,
      variables: { type: 'ISSUE' },
    });
    const project = await gql(create, {
      ...ownerScope,
      variables: { type: 'PROJECT' },
    });
    expectNoGraphQLErrors(issue);
    expectNoGraphQLErrors(project);
    const issueId: string = issue.body.data.createCustomFieldDefinition.id;
    const projectId: string = project.body.data.createCustomFieldDefinition.id;
    for (const mutation of [update, remove]) {
      for (const scope of [memberScope, issueScope]) {
        const denied = await gql(mutation, {
          ...scope,
          variables: { id: projectId },
        });
        expect(denied.body.errors?.[0]?.extensions.code).toBe('FORBIDDEN');
      }
      expectNoGraphQLErrors(
        await gql(mutation, { ...issueScope, variables: { id: issueId } }),
      );
    }
    const filled = await gql(
      `mutation {
      createProject(input: {name: "Small project", customFields: [{key: "size", value: "S"}]}) {
        customField(key: "size") { jsonValue }
      }
    }`,
      memberScope,
    );
    expectNoGraphQLErrors(filled);
    expect(filled.body.data.createProject.customField.jsonValue).toBe('S');
  });

  it('prices batch custom field reads by key and settles only executed child fields', async () => {
    const owner = await createAuthenticatedUser('Field cost owner');
    const workspace = await createWorkspace(owner, 'Field costs');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const setup = await gql(
      `mutation {
      createCustomFieldDefinition(input:{ownerType:PROJECT,key:"size",name:"Size",type:TEXT}) { id }
      createProject(input:{name:"Release"}) { id }
    }`,
      scope,
    );
    expectNoGraphQLErrors(setup);
    const variables = { id: setup.body.data.createProject.id as string };
    for (const [selection, requested, actual] of [
      ['customField(key:"size"){jsonValue}', 2, 2],
      ['customFields(keys:["size"]){jsonValue}', 2, 2],
      ['customFields(keys:[]){definition{key}}', 2, 2],
      ['customFields(keys:["size","missing","size"]){jsonValue}', 4, 4],
      ['customFields(keys:["size","missing","size"]){definition{key}}', 7, 6],
    ] as const) {
      const result = await gql(
        `query($id:ID!){project(id:$id){${selection}}}`,
        { ...scope, variables },
      );
      expectNoGraphQLErrors(result);
      expect(result.body.extensions.cost).toMatchObject({
        requestedQueryCost: requested,
        actualQueryCost: actual,
      });
    }
  });

  it('accepts required custom fields from a service account with direct grants and rejects empty values', async () => {
    const owner = await createAuthenticatedUser('Required field owner');
    const workspace = await createWorkspace(owner, 'Required fields');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Project writer',
      memberId: null,
      permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
    });
    const writer = { workspaceId: workspace.id, bearerToken: key.apiKey };
    const definition = await gql(
      'mutation { createCustomFieldDefinition(input:{ownerType:PROJECT, key:"codes", name:"Codes", type:TEXT_LIST, validations:{required:true}}) { id } }',
      scope,
    );
    expectNoGraphQLErrors(definition);
    const create =
      'mutation($input:CreateProjectInput!){createProject(input:$input){id}}';
    const input = {
      name: 'Release',
      customFields: [{ key: 'codes', value: '["A"]' }],
    };
    const created = await gql(create, { ...writer, variables: { input } });
    expectNoGraphQLErrors(created);
    const id = created.body.data.createProject.id as string;
    const rejected = await gql(
      'mutation($id:ID!){updateProject(id:$id,input:{customFields:[{key:"codes",value:"[]"}]}){id}}',
      { ...writer, variables: { id } },
    );
    expect(rejected.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    const read = await gql(
      'query($id:ID!){project(id:$id){customField(key:"codes"){jsonValue}}}',
      { ...writer, variables: { id } },
    );
    expectNoGraphQLErrors(read);
    expect(read.body.data.project.customField.jsonValue).toEqual(['A']);
  });

  it('enforces workspace role restrictions on Project custom fields through GraphQL', async () => {
    const owner = await createAuthenticatedUser('Role policy owner');
    const member = await createAuthenticatedUser('Role policy member');
    const workspace = await createWorkspace(owner, 'Role policies');
    await addWorkspaceMember(owner, workspace.id, member.email);
    const ownerScope = { workspaceId: workspace.id, cookies: owner.cookies };
    const memberScope = { workspaceId: workspace.id, cookies: member.cookies };
    const definition = await gql(
      `mutation {
      createCustomFieldDefinition(input: {ownerType:PROJECT, key:"budget", name:"Budget", type:INTEGER, writeRoles:[OWNER]}) { id readRoles writeRoles }
    }`,
      ownerScope,
    );
    expectNoGraphQLErrors(definition);
    const field = definition.body.data.createCustomFieldDefinition;
    expect(field).toMatchObject({ readRoles: null, writeRoles: ['OWNER'] });
    const create =
      'mutation {createProject(input:{name:"Budget project",customFields:[{key:"budget",value:"5"}]}){id}}';
    const deniedCreate = await gql(create, memberScope);
    expect(deniedCreate.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const created = await gql(create, ownerScope);
    expectNoGraphQLErrors(created);
    const id = created.body.data.createProject.id as string;
    const variables = { id };
    const read =
      'query($id:ID!){project(id:$id){name customField(key:"budget"){jsonValue}}}';
    expect(
      (await gql(read, { ...memberScope, variables })).body.data.project
        .customField.jsonValue,
    ).toBe(5);
    const deniedEdit = await gql(
      'mutation($id:ID!){updateProject(id:$id,input:{name:"Incorrect",customFields:[{key:"budget",value:null}]}){id}}',
      { ...memberScope, variables },
    );
    expect(deniedEdit.body.errors[0].extensions.code).toBe('FORBIDDEN');
    const update =
      'mutation($input:UpdateCustomFieldDefinitionInput!){updateCustomFieldDefinition(input:$input){id}}';
    const invalid = await gql(update, {
      ...ownerScope,
      variables: { input: { id: field.id, readRoles: [] } },
    });
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const locked = await gql(update, {
      ...ownerScope,
      variables: { input: { id: field.id, readRoles: [], writeRoles: [] } },
    });
    expectNoGraphQLErrors(locked);
    const hidden = await gql(read, { ...ownerScope, variables });
    expectNoGraphQLErrors(hidden);
    expect(hidden.body.data.project).toEqual({
      name: 'Budget project',
      customField: null,
    });
  });

  it('returns only registered workspace roles for persisted custom field definitions', async () => {
    const owner = await createAuthenticatedUser('Role catalog owner');
    const workspace = await createWorkspace(owner, 'Role catalog');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const created = await gql(
      'mutation { createCustomFieldDefinition(input:{ownerType:PROJECT, key:"budget", name:"Budget", type:INTEGER}) { id } }',
      scope,
    );
    expectNoGraphQLErrors(created);
    const id = created.body.data.createCustomFieldDefinition.id as string;
    // Simulate a persisted policy from a deployment that registered finance.
    await migrationOrm.em.execute(
      "update custom_field_definition set read_roles = array['finance', 'owner'], write_roles = array['finance'] where id = ?",
      [id],
    );
    const result = await gql(
      'query($id:ID!) { customFieldDefinition(id:$id) { readRoles writeRoles } customFieldDefinitions(ownerType:PROJECT, first:10) { edges { node { readRoles writeRoles } } } }',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(result);
    const policy = { readRoles: ['OWNER'], writeRoles: [] };
    expect(result.body.data).toEqual({
      customFieldDefinition: policy,
      customFieldDefinitions: { edges: [{ node: policy }] },
    });
  });

  it('enforces the custom field list item count through GraphQL', async () => {
    const user = await createAuthenticatedUser('Custom field list size');
    const workspace = await createWorkspace(user, 'Custom field list size');
    const scope = { cookies: user.cookies, workspaceId: workspace.id };
    const definition = await gql(
      'mutation { createCustomFieldDefinition(input:{ownerType:PROJECT, type:TEXT_LIST, key:"notes", name:"Notes"}) { id } }',
      scope,
    );
    expectNoGraphQLErrors(definition);
    const values = Array.from({ length: 128 }, (_, index) => String(index));
    const create = () =>
      gql(
        'mutation($input: CreateProjectInput!) { createProject(input:$input) { id } }',
        {
          ...scope,
          variables: {
            input: {
              name: 'Large list',
              customFields: [{ key: 'notes', value: JSON.stringify(values) }],
            },
          },
        },
      );
    expectNoGraphQLErrors(await create());
    values.push('extra');
    const rejected = await create();
    expect(rejected.body.errors?.[0].message).toContain(
      'Invalid text_list value',
    );
  });

  it('stores JSON up to 32 levels and preserves the value when a deeper update fails', async () => {
    const user = await createAuthenticatedUser('JSON field owner');
    const workspace = await createWorkspace(user, 'JSON fields');
    const scope = { cookies: user.cookies, workspaceId: workspace.id };
    expectNoGraphQLErrors(
      await gql(
        'mutation { createCustomFieldDefinition(input: { ownerType: PROJECT, key: "data", name: "Data", type: JSON }) { id } }',
        scope,
      ),
    );
    let nested: unknown = 1;
    for (let level = 0; level < 32; level++) {
      nested = level % 2 === 0 ? [nested] : { child: nested };
    }
    const created = await gql(
      'mutation($input:CreateProjectInput!){createProject(input:$input){id}}',
      {
        ...scope,
        variables: {
          input: {
            name: 'JSON project',
            customFields: [{ key: 'data', value: JSON.stringify(nested) }],
          },
        },
      },
    );
    expectNoGraphQLErrors(created);
    const id = created.body.data.createProject.id as string;
    const update =
      'mutation($id:ID!, $value:String!){updateProject(id:$id,input:{customFields:[{key:"data",value:$value}]}){customField(key:"data"){jsonValue}}}';
    const rejected = await gql(update, {
      ...scope,
      variables: { id, value: JSON.stringify([nested]) },
    });
    expect(rejected.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining('JSON nesting exceeds 32 levels'),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    const rounded = await gql(update, {
      ...scope,
      variables: { id, value: '{"count":9007199254740993}' },
    });
    expect(rounded.body.errors?.[0]).toMatchObject({
      message: expect.stringContaining('JSON number loses precision'),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    const read = await gql(
      'query($id:ID!){project(id:$id){customField(key:"data"){jsonValue}}}',
      { ...scope, variables: { id } },
    );
    expectNoGraphQLErrors(read);
    expect(read.body.data.project.customField.jsonValue).toEqual(nested);

    const updated = await gql(update, {
      ...scope,
      variables: { id, value: JSON.stringify('hello') },
    });
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.updateProject.customField.jsonValue).toBe('hello');
  });

  it('isolates custom fields by workspace and owner type and applies patches atomically', async () => {
    const user = await createAuthenticatedUser('Custom field owner');
    const alpha = await createWorkspace(user, 'Custom fields alpha');
    const beta = await createWorkspace(user, 'Custom fields beta');
    const scope = { cookies: user.cookies, workspaceId: alpha.id };
    const run = (
      query: string,
      variables: Record<string, unknown>,
      workspaceId = alpha.id,
    ) => gql(query, { ...scope, workspaceId, variables });
    const define = async (ownerType: string, type: string) => {
      const result = await run(
        'mutation($input: CreateCustomFieldDefinitionInput!) { createCustomFieldDefinition(input:$input) { id ownerType } }',
        {
          input: {
            ownerType,
            key: 'estimate',
            name: 'Estimate',
            type,
            validations: { required: true },
          },
        },
      );
      expectNoGraphQLErrors(result);
      expect(result.body.data.createCustomFieldDefinition.ownerType).toBe(
        ownerType,
      );
      return result.body.data.createCustomFieldDefinition.id as string;
    };
    const issueDefinition = await define('ISSUE', 'INTEGER');
    const projectDefinition = await define('PROJECT', 'TEXT');
    const listDefinitions =
      'query($filter: CustomFieldDefinitionFilter!) { customFieldDefinitions(ownerType: ISSUE, first: 10, filter: $filter) { edges { node { id ownerType } } } }';
    const since = '2000-01-01T00:00:00Z';
    const listed = await run(listDefinitions, {
      filter: {
        key: 'estimate',
        type: 'integer',
        created_at: { $gte: since },
        updated_at: { $gte: since },
      },
    });
    expectNoGraphQLErrors(listed);
    expect(listed.body.data.customFieldDefinitions.edges).toEqual([
      { node: { id: issueDefinition, ownerType: 'ISSUE' } },
    ]);
    for (const field of ['created_at', 'updated_at']) {
      const older = await run(listDefinitions, {
        filter: { [field]: { $lt: since } },
      });
      expectNoGraphQLErrors(older);
      expect(older.body.data.customFieldDefinitions.edges).toEqual([]);
    }
    expect(
      (
        await run(
          '{ customFieldDefinitions(ownerType: FILE, first: 1) { edges { node { id } } } }',
          {},
        )
      ).body.errors,
    ).toBeDefined();
    const [state] = await workspaceStates(scope);
    const createProject =
      'mutation($input: CreateProjectInput!) { createProject(input:$input) { id customField(key:"estimate") { jsonValue } } }';
    expect(
      (await run(createProject, { input: { name: 'Missing required' } })).body
        .errors,
    ).toBeDefined();
    const project = await run(createProject, {
      input: {
        name: 'Sized project',
        customFields: [{ definitionId: projectDefinition, value: 'large' }],
      },
    });
    expectNoGraphQLErrors(project);
    expect(project.body.data.createProject.customField.jsonValue).toBe('large');
    const issue = await run(
      'mutation($input: CreateIssueInput!) { createIssue(input:$input) { id customFields(keys:["missing","estimate"]) { key jsonValue } } }',
      {
        input: {
          title: 'Sized issue',
          stateId: state.id,
          priority: 0,
          customFields: [{ key: 'estimate', value: '5' }],
        },
      },
    );
    expectNoGraphQLErrors(issue);
    expect(issue.body.data.createIssue.customFields).toEqual([
      null,
      { key: 'estimate', jsonValue: 5 },
    ]);
    const ownerId = issue.body.data.createIssue.id as string;
    const updateIssue =
      'mutation($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { id title } }';
    const updateProject =
      'mutation($id: ID!, $input: UpdateProjectInput!) { updateProject(id: $id, input: $input) { id name customField(key:"estimate") { jsonValue } } }';
    const projectId = project.body.data.createProject.id as string;
    const editProject = await run(updateProject, {
      id: projectId,
      input: {
        name: 'Resized project',
        customFields: [{ key: 'estimate', value: 'small' }],
      },
    });
    expectNoGraphQLErrors(editProject);
    expect(editProject.body.data.updateProject).toMatchObject({
      name: 'Resized project',
      customField: { jsonValue: 'small' },
    });
    const rejectedEdit = await run(updateProject, {
      id: projectId,
      input: {
        name: 'Should roll back',
        customFields: [{ key: 'estimate', value: 'two\nlines' }],
      },
    });
    expect(rejectedEdit.body.errors?.[0].message).toContain(
      'Invalid text value',
    );
    expectNoGraphQLErrors(
      await run(updateProject, {
        id: projectId,
        input: { description: 'Ordinary edit' },
      }),
    );
    const persistedProject = await run(updateProject, {
      id: projectId,
      input: { customFields: [] },
    });
    expectNoGraphQLErrors(persistedProject);
    expect(persistedProject.body.data.updateProject).toMatchObject({
      name: 'Resized project',
      customField: { jsonValue: 'small' },
    });
    const patch = (
      definitionId: string,
      value: unknown,
      workspaceId = alpha.id,
    ) =>
      run(
        updateIssue,
        { id: ownerId, input: { customFields: [{ definitionId, value }] } },
        workspaceId,
      );
    expectGraphQLError(await patch(projectDefinition, 'bad'));
    expectGraphQLError(await patch(issueDefinition, '6', beta.id));
    expectGraphQLError(await patch(issueDefinition, 'six'));
    const updated = await patch(issueDefinition.toUpperCase(), '6');
    expectNoGraphQLErrors(updated);
    // GraphQL executes top-level mutation fields serially in the same request.
    const renamed = await run(
      `mutation($issue: ID!, $definition: ID!) {
        before: updateIssue(id: $issue, input: {}) {
          customFields(keys: ["estimate", "points"]) { jsonValue }
        }
        updateCustomFieldDefinition(input: { id: $definition, key: "points" }) { key }
        after: updateIssue(id: $issue, input: {}) {
          customFields(keys: ["estimate", "points", "points"]) { jsonValue }
        }
      }`,
      { issue: ownerId, definition: issueDefinition },
    );
    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.before.customFields).toEqual([
      { jsonValue: 6 },
      null,
    ]);
    expect(renamed.body.data.after.customFields).toEqual([
      null,
      { jsonValue: 6 },
      { jsonValue: 6 },
    ]);
    const noteDefinition = await run(
      'mutation($input: CreateCustomFieldDefinitionInput!) { createCustomFieldDefinition(input:$input) { id } }',
      {
        input: {
          ownerType: 'ISSUE',
          type: 'TEXT',
          name: 'Team note',
          key: 'team_note',
        },
      },
    );
    expectNoGraphQLErrors(noteDefinition);
    const noteId = noteDefinition.body.data.createCustomFieldDefinition
      .id as string;
    const invalidBatch = await run(updateIssue, {
      id: ownerId,
      input: {
        title: 'Should roll back',
        customFields: [
          { definitionId: noteId, value: 'note' },
          { definitionId: issueDefinition, value: 'invalid number' },
        ],
      },
    });
    expectGraphQLError(invalidBatch);
    const unchanged = await run(
      'query($id: ID!) { issue(id: $id) { title } }',
      { id: ownerId },
    );
    expectNoGraphQLErrors(unchanged);
    expect(unchanged.body.data.issue.title).toBe('Sized issue');
    const [writeNote, writePoints] = await Promise.all([
      run(updateIssue, {
        id: ownerId,
        input: {
          customFields: [{ definitionId: noteId, value: 'note' }],
        },
      }),
      patch(issueDefinition, '7'),
    ]);
    expectNoGraphQLErrors(writeNote);
    expectNoGraphQLErrors(writePoints);
    expect(
      await migrationOrm.em.execute(
        'select custom_fields from issue where id = ?',
        [ownerId],
      ),
    ).toEqual([{ custom_fields: { [issueDefinition]: 7, [noteId]: 'note' } }]);
    const editor = await createWorkspaceApiKey(user, alpha.id, {
      name: 'Custom field editor',
      memberId: null,
      permissions: ['PROJECT_MANAGEMENT__READ', 'PROJECT_MANAGEMENT__WRITE'],
    });
    const clearNote = await gql(updateIssue, {
      workspaceId: alpha.id,
      bearerToken: editor.apiKey,
      variables: {
        id: ownerId,
        input: {
          customFields: [{ definitionId: noteId, value: null }],
        },
      },
    });
    expectNoGraphQLErrors(clearNote);
    expect(
      await migrationOrm.em.execute(
        'select last_modified_by_id from issue where id = ?',
        [ownerId],
      ),
    ).toEqual([{ last_modified_by_id: editor.memberId }]);
    expectNoGraphQLErrors(await patch(noteId, 'note'));
    const remove = await run(
      'mutation($id:ID!) { deleteCustomFieldDefinition(id:$id) }',
      { id: noteId },
    );
    expectNoGraphQLErrors(remove);
    expectNoGraphQLErrors(
      await run('mutation($id: ID!) { archiveIssue(id: $id) { id } }', {
        id: ownerId,
      }),
    );
    const archivedEdit = await patch(issueDefinition, '8');
    expectGraphQLError(archivedEdit);
    expect(archivedEdit.body.errors[0].message).toContain('Restore this issue');
    expectNoGraphQLErrors(
      await run('mutation($id: ID!) { deleteProject(id: $id) }', {
        id: projectId,
      }),
    );
    const deletedEdit = await run(updateProject, {
      id: projectId,
      input: { customFields: [{ key: 'estimate', value: 'changed' }] },
    });
    expectGraphQLError(deletedEdit);
    expect(deletedEdit.body.errors[0].message).toContain(
      'Restore this project',
    );
    const removeProjectField = await run(
      'mutation($id:ID!) { deleteCustomFieldDefinition(id:$id) }',
      { id: projectDefinition },
    );
    expectNoGraphQLErrors(removeProjectField);
    const replacement = await define('PROJECT', 'TEXT');
    expect(replacement).not.toBe(projectDefinition);
    expect(
      await migrationOrm.em.execute(
        'select id from custom_field_definition where id = ? and deleted_at is not null',
        [projectDefinition],
      ),
    ).toEqual([{ id: projectDefinition }]);
    await runRetentionSchedules([
      'CustomFieldRetentionScheduler.purgeDeletedFieldValues',
    ]);
    expect(
      await migrationOrm.em.execute(
        'select id from custom_field_definition where id in (?, ?)',
        [projectDefinition, replacement],
      ),
    ).toEqual([{ id: replacement }]);
    expect(
      await migrationOrm.em.execute(
        'select custom_fields from issue where id = ?',
        [ownerId],
      ),
    ).toEqual([{ custom_fields: { [issueDefinition]: 7 } }]);
    expect(
      await migrationOrm.em.execute(
        'select custom_fields from project where id = ?',
        [projectId],
      ),
    ).toEqual([{ custom_fields: {} }]);
  });

  it('scopes labels and issue links to a workspace', async () => {
    const owner = await createAuthenticatedUser('Label owner');
    const alpha = await createWorkspace(owner, 'Label workspace');
    const beta = await createWorkspace(owner, 'Foreign label workspace');
    const alphaScope = { cookies: owner.cookies, workspaceId: alpha.id };
    const betaScope = { cookies: owner.cookies, workspaceId: beta.id };
    const [state] = await workspaceStates(alphaScope);
    const issue = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...alphaScope,
        variables: {
          input: { title: 'Labelled issue', stateId: state.id, priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    const issueId = issue.body.data.createIssue.id as string;

    const createLabel = (scope: typeof alphaScope) =>
      gql(
        'mutation ($input: CreateLabelInput!) { createLabel(input: $input) { __typename id color } }',
        {
          ...scope,
          variables: {
            input: { name: 'Bug', color: '#de350b' },
          },
        },
      );
    const local = await createLabel(alphaScope);
    const foreign = await createLabel(betaScope);
    expectNoGraphQLErrors(local);
    expectNoGraphQLErrors(foreign);
    const localId = local.body.data.createLabel.id as string;
    const foreignId = foreign.body.data.createLabel.id as string;
    expect(local.body.data.createLabel).toMatchObject({
      __typename: 'IssueLabel',
      color: '#de350b',
    });
    expect((await createLabel(alphaScope)).body.errors[0].extensions.code).toBe(
      'CONFLICT',
    );

    const setLabels = (labelIds: string[]) =>
      gql(
        'mutation ($input: SetIssueLabelsInput!) { setIssueLabels(input: $input) { id } }',
        { ...alphaScope, variables: { input: { issueId, labelIds } } },
      );
    expectNoGraphQLErrors(await setLabels([localId, localId]));
    expect((await setLabels([foreignId])).body.errors[0].extensions.code).toBe(
      'BAD_REQUEST',
    );

    const scoped = migrationOrm.em.fork({
      session: {
        role: 'authenticated',
        variables: { 'app.auth.workspace.id': alpha.id },
      },
    });
    await expect(
      scoped.execute(
        'insert into issue_label (id, issue_id, label_id, workspace_id) values (?, ?, ?, ?)',
        [uuidv7(), issueId, foreignId, alpha.id],
      ),
    ).rejects.toThrow(/issue_label_workspace_label_foreign/i);

    const update = await gql(
      'mutation ($id: ID!, $input: UpdateLabelInput!) { updateLabel(id: $id, input: $input) { color } }',
      {
        ...alphaScope,
        variables: { id: localId, input: { color: '#112233' } },
      },
    );
    expectNoGraphQLErrors(update);
    expect(update.body.data.updateLabel.color).toBe('#112233');

    const readLabels = () =>
      gql(
        'query ($id: ID!) { issue(id: $id) { labels(first: 1) { __typename edges { node { id color } } } } }',
        { ...alphaScope, variables: { id: issueId } },
      );
    const linked = await readLabels();
    expectNoGraphQLErrors(linked);
    expect(linked.body.data.issue.labels.__typename).toBe(
      'IssueLabelConnection',
    );
    expect(linked.body.data.issue.labels.edges).toEqual([
      { node: { id: localId, color: '#112233' } },
    ]);
    const foreignLookup = await gql(
      'query ($id: ID!) { label(id: $id) { id } }',
      { ...betaScope, variables: { id: localId } },
    );
    expectNoGraphQLErrors(foreignLookup);
    expect(foreignLookup.body.data.label).toBeNull();

    expectNoGraphQLErrors(await setLabels([]));
    const cleared = await readLabels();
    expectNoGraphQLErrors(cleared);
    expect(cleared.body.data.issue.labels.edges).toEqual([]);
    expectNoGraphQLErrors(await setLabels([localId]));

    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { deleteLabel(id: $id) }', {
        ...alphaScope,
        variables: { id: localId },
      }),
    );
    const unlinked = await readLabels();
    expectNoGraphQLErrors(unlinked);
    expect(unlinked.body.data.issue.labels.edges).toEqual([]);
  });

  it.each(['reference', 'deletion'] as const)(
    'preserves file integrity when the %s transaction writes first',
    async (firstWrite) => {
      const owner = await createAuthenticatedUser('File concurrency');
      const workspace = await createWorkspace(owner, 'Concurrent file updates');
      const scope = { cookies: owner.cookies, workspaceId: workspace.id };
      const [state] = await workspaceStates(scope);
      const issue = await gql(
        'mutation ($state: ID!) { createIssue(input: { title: "Concurrent attachment", stateId: $state, priority: 0 }) { id } }',
        { ...scope, variables: { state: state.id } },
      );
      expectNoGraphQLErrors(issue);

      const fileId = uuidv7();
      await migrationOrm.em.execute(
        "insert into file (id, workspace_id, status, filename, mime_type, size, storage_key) values (?, ?, 'ready', 'note.txt', 'text/plain', 1, ?)",
        [fileId, workspace.id, fileId],
      );
      const attach = {
        text: "insert into file_reference (id, file_id, workspace_id, owner_type, owner_id) values ($1, $2, $3, 'issue', $4)",
        values: [
          uuidv7(),
          fileId,
          workspace.id,
          issue.body.data.createIssue.id as string,
        ],
      };
      const mark = {
        text: "update file set status = 'deleting' where id = $1",
        values: [fileId],
      };
      const referenceFirst = firstWrite === 'reference';
      const first = new Client({ connectionString: databaseUrl });
      const second = new Client({ connectionString: databaseUrl });
      try {
        for (const client of [first, second]) {
          await client.connect();
          await client.query('set role authenticated');
          await client.query(
            "select set_config('app.auth.workspace.id', $1, false)",
            [workspace.id],
          );
          await client.query("set statement_timeout = '10s'");
          await client.query('begin');
        }
        const {
          rows: [waiter],
        } = await second.query<{ pid: number }>(
          'select pg_backend_pid() as pid',
        );
        await first.query(referenceFirst ? attach : mark);
        await Promise.all([
          referenceFirst
            ? second.query(mark)
            : expect(second.query(attach)).rejects.toMatchObject({
                code: '42501',
              }),
          (async () => {
            await expect
              .poll(async () => {
                const {
                  rows: [lock],
                } = await first.query<{ waiting: boolean }>(
                  'select pg_backend_pid() = any(pg_blocking_pids($1)) as waiting',
                  [waiter.pid],
                );
                return lock.waiting;
              })
              .toBe(true);
            await first.query('commit');
          })(),
        ]);
        await second.query(referenceFirst ? 'commit' : 'rollback');
        const restore = await first.query(
          "update file set status = 'ready' where id = $1",
          [fileId],
        );
        expect(restore.rowCount).toBe(0);
        const hardDelete = await first.query('delete from file where id = $1', [
          fileId,
        ]);
        expect(hardDelete.rowCount).toBe(0);
        const { rows } = await first.query(
          "select status = 'deleting' as pending, exists (select 1 from file_reference where file_id = $1) as used from file where id = $1",
          [fileId],
        );
        expect(rows).toEqual([{ pending: true, used: referenceFirst }]);
      } finally {
        await Promise.all([first.end(), second.end()]);
        await migrationOrm.em.execute('delete from workspace where id = ?', [
          workspace.id,
        ]);
        await migrationOrm.em.execute('delete from file where id = ?', [
          fileId,
        ]);
      }
    },
  );

  it('rejects a staged image without creating a File when saving an issue', async () => {
    const owner = await createAuthenticatedUser('Pending attachment');
    const workspace = await createWorkspace(
      owner,
      'Failed attachment transaction',
    );
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [state] = await workspaceStates(scope);
    const upload = await gql(
      'mutation { createTemporaryFileUploads(input: [{name: "rollback.png", mimeType: "image/png", fileSize: 1}]) { resourceUrl fields { name value } } }',
      scope,
    );
    expectNoGraphQLErrors(upload);
    const [staged] = upload.body.data.createTemporaryFileUploads as {
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
    const path = new URL(staged.resourceUrl).pathname;
    imageFixtures.set(path, Buffer.from('x'));
    temporaryImageTokens.set(
      path,
      staged.fields.find(
        (field) => field.name === 'x-amz-meta-storage-upload-token',
      )?.value ?? '',
    );
    const rejected = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: {
            title: 'Rejected attachment',
            stateId: state.id,
            priority: 0,
            description: `![file](${staged.resourceUrl})`,
          },
        },
      },
    );
    expect(rejected.body.errors).toHaveLength(1);
    expect(rejected.body.errors[0].message).toContain('Create the file');
    expect(
      await migrationOrm.em.execute(
        'select id from file where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([]);
  });

  it('exposes pending and failed imports only in the owning workspace', async () => {
    const owner = await createAuthenticatedUser('File importer');
    const workspace = await createWorkspace(owner, 'Import');
    const other = await createWorkspace(owner, 'Other imports');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const created = await gql(
      'mutation { createWorkspaceFile(input: { originalSource: "http://127.0.0.1/private.png" }) { id status url } }',
      scope,
    );
    expectNoGraphQLErrors(created);
    const { id } = created.body.data.createWorkspaceFile as { id: string };
    const read = (workspaceId: string) =>
      gql(
        'query ($id: ID!) { currentWorkspace { file(id: $id) { status url } } }',
        {
          ...scope,
          workspaceId,
          variables: { id },
        },
      );
    expect((await read(workspace.id)).body.data.currentWorkspace.file).toEqual({
      status: 'PENDING',
      url: null,
    });
    expect((await read(other.id)).body.data.currentWorkspace.file).toBeNull();
    await startWorker();
    await vi.waitFor(
      async () => {
        expect(
          (await read(workspace.id)).body.data.currentWorkspace.file,
        ).toEqual({
          status: 'FAILED',
          url: null,
        });
      },
      { timeout: 10000, interval: 150 },
    );
    expect((await read(other.id)).body.data.currentWorkspace.file).toBeNull();
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { deleteWorkspaceFile(id: $id) }', {
        ...scope,
        variables: { id },
      }),
    );
    expect(
      (await read(workspace.id)).body.data.currentWorkspace.file,
    ).toBeNull();
  });

  it('manages personal user files isolated from workspace files and purges objects when the user is deleted', async () => {
    const owner = await createAuthenticatedUser('Personal file owner');
    const peer = await createAuthenticatedUser('Personal file peer');
    const workspace = await createWorkspace(owner, 'Personal file workspace');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };

    const uploadResult = await gql(
      'mutation ($input: [TemporaryFileUploadInput!]!) { createTemporaryFileUploads(input: $input) { resourceUrl fields { name value } } }',
      {
        cookies: owner.cookies,
        variables: {
          input: [
            { name: 'avatar.png', mimeType: 'image/png', fileSize: 8 },
            { name: 'draft.txt', mimeType: 'text/plain', fileSize: 10 },
          ],
        },
      },
    );
    expectNoGraphQLErrors(uploadResult);
    const [avatarUpload, draftUpload] = uploadResult.body.data
      .createTemporaryFileUploads as {
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
    const avatarPath = new URL(avatarUpload.resourceUrl).pathname;
    const draftPath = new URL(draftUpload.resourceUrl).pathname;
    imageFixtures.set(avatarPath, Buffer.from('avatar!!'));
    temporaryImageTokens.set(
      avatarPath,
      avatarUpload.fields.find(
        ({ name }) => name === 'x-amz-meta-storage-upload-token',
      )?.value ?? '',
    );
    imageFixtures.set(draftPath, Buffer.from('user draft'));
    temporaryImageTokens.set(
      draftPath,
      draftUpload.fields.find(
        ({ name }) => name === 'x-amz-meta-storage-upload-token',
      )?.value ?? '',
    );

    try {
      const createdAvatar = await gql(
        'mutation ($input: CreateUserFileInput!) { createUserFile(input: $input) { id status filename url } }',
        {
          ...scope,
          variables: {
            input: {
              originalSource: avatarUpload.resourceUrl,
              filename: 'avatar.png',
            },
          },
        },
      );
      expectNoGraphQLErrors(createdAvatar);
      const avatarId = createdAvatar.body.data.createUserFile.id as string;

      const createdDraft = await gql(
        'mutation ($input: CreateUserFileInput!) { createUserFile(input: $input) { id } }',
        {
          cookies: owner.cookies,
          variables: {
            input: {
              originalSource: draftUpload.resourceUrl,
              filename: 'draft.txt',
            },
          },
        },
      );
      expectNoGraphQLErrors(createdDraft);
      const draftId = createdDraft.body.data.createUserFile.id as string;

      await startWorker();
      const userFileQuery =
        'query ($id: ID!) { currentUser { file(id: $id) { id status filename alt url isUsed user { id } } } }';
      await vi.waitFor(
        async () => {
          const avatarRead = await gql(userFileQuery, {
            ...scope,
            variables: { id: avatarId },
          });
          const draftRead = await gql(userFileQuery, {
            cookies: owner.cookies,
            variables: { id: draftId },
          });
          expectNoGraphQLErrors(avatarRead);
          expectNoGraphQLErrors(draftRead);
          expect(avatarRead.body.data.currentUser.file.status).toBe('READY');
          expect(draftRead.body.data.currentUser.file.status).toBe('READY');
        },
        { timeout: 10000, interval: 150 },
      );

      const readyAvatar = (
        await gql(userFileQuery, {
          ...scope,
          variables: { id: avatarId },
        })
      ).body.data.currentUser.file as {
        id: string;
        url: string;
        user: { id: string };
      };
      expect(readyAvatar.user.id).toBe(owner.user.id);
      expect(readyAvatar.url).toContain(`#file=${avatarId}`);

      // Personal files never leak into workspace file queries or to other users.
      const crossScopeCheck = await gql(
        `query ($id: ID!) {
          currentUser { files(first: 10) { edges { node { id } } } }
          currentWorkspace {
            file(id: $id) { id }
            files(first: 10) { edges { node { id } } }
          }
        }`,
        { ...scope, variables: { id: avatarId } },
      );
      expectNoGraphQLErrors(crossScopeCheck);
      expect(
        crossScopeCheck.body.data.currentUser.files.edges.map(
          ({ node }: { node: { id: string } }) => node.id,
        ),
      ).toEqual(expect.arrayContaining([avatarId, draftId]));
      expect(crossScopeCheck.body.data.currentWorkspace).toEqual({
        file: null,
        files: { edges: [] },
      });

      const peerRead = await gql(userFileQuery, {
        cookies: peer.cookies,
        variables: { id: avatarId },
      });
      expectNoGraphQLErrors(peerRead);
      expect(peerRead.body.data.currentUser.file).toBeNull();

      const updated = await gql(
        'mutation ($id: ID!, $input: UpdateUserFileInput!) { updateUserFile(id: $id, input: $input) { id filename alt } }',
        {
          cookies: owner.cookies,
          variables: {
            id: avatarId,
            input: { filename: 'profile.png', alt: 'Profile picture' },
          },
        },
      );
      expectNoGraphQLErrors(updated);
      expect(updated.body.data.updateUserFile).toEqual({
        id: avatarId,
        filename: 'profile.png',
        alt: 'Profile picture',
      });

      const readyDraftUrl = (
        await gql(userFileQuery, {
          cookies: owner.cookies,
          variables: { id: draftId },
        })
      ).body.data.currentUser.file.url as string;
      const draftStoragePath = new URL(readyDraftUrl, baseUrl).pathname.replace(
        '/api/files/',
        '/example-uploads/',
      );
      const deletedDraft = await gql(
        'mutation ($id: ID!) { deleteUserFile(id: $id) }',
        { cookies: owner.cookies, variables: { id: draftId } },
      );
      expectNoGraphQLErrors(deletedDraft);
      expect(deletedDraft.body.data.deleteUserFile).toBe(draftId);
      await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
      expect(imageFixtures.has(draftStoragePath)).toBe(false);

      const avatarStoragePath = new URL(
        readyAvatar.url,
        baseUrl,
      ).pathname.replace('/api/files/', '/example-uploads/');
      const avatarStorageKey = avatarStoragePath.replace(
        '/example-uploads/',
        '',
      );
      expectNoGraphQLErrors(
        await gql('mutation { deleteCurrentUser { success } }', {
          cookies: owner.cookies,
        }),
      );
      expect(
        await migrationOrm.em.execute(
          'select user_id, workspace_id, status from file where storage_key = ?',
          [avatarStorageKey],
        ),
      ).toEqual([{ user_id: null, workspace_id: null, status: 'ready' }]);
      await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
      expect(imageFixtures.has(avatarStoragePath)).toBe(false);
      expect(
        await migrationOrm.em.execute(
          'select 1 from file where storage_key = ?',
          [avatarStorageKey],
        ),
      ).toEqual([]);
    } finally {
      imageFixtures.delete(avatarPath);
      temporaryImageTokens.delete(avatarPath);
      imageFixtures.delete(draftPath);
      temporaryImageTokens.delete(draftPath);
    }
  });

  it('signs issue and comment Markdown on GraphQL reads and stores stable addresses after edits', async () => {
    const owner = await createAuthenticatedUser('Issue image reader');
    const workspace = await createWorkspace(owner, 'Private issue images');
    const scope = { cookies: owner.cookies, workspaceId: workspace.id };
    const [state] = await workspaceStates(scope);
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP9sAAAAASUVORK5CYII=',
      'base64',
    );
    const uploadMutation =
      'mutation ($input: [TemporaryFileUploadInput!]!) { createTemporaryFileUploads(input: $input) { resourceUrl fields { name value } } }';
    const uploadVariables = {
      input: [
        {
          name: 'screenshot.PNG',
          mimeType: 'image/png',
          fileSize: image.length,
        },
        { name: 'notes.txt', mimeType: 'text/plain', fileSize: 12 },
      ],
    };
    const uploadResult = await gql(uploadMutation, {
      cookies: owner.cookies,
      variables: uploadVariables,
    });
    const apiKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Private image reader',
      permissions: ['PROJECT_MANAGEMENT__READ'],
    });
    expectNoGraphQLErrors(uploadResult);
    const [upload, textUpload] = uploadResult.body.data
      .createTemporaryFileUploads as {
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
    expect(new URL(textUpload.resourceUrl).pathname).toMatch(/\/tmp\/.*\.txt$/);
    const temporaryUrl = new URL(upload.resourceUrl);
    expect(temporaryUrl.hash).toBe('');
    expect(temporaryUrl.searchParams.get('X-Amz-Expires')).toBe('86400');
    const fixturePath = temporaryUrl.pathname;
    const storageProof = upload.fields.find(
      ({ name }) => name === 'x-amz-meta-storage-upload-token',
    );
    expect(fixturePath).toMatch(/^\/example-uploads\/tmp\//);
    expect(storageProof?.value).toBeTruthy();
    temporaryImageTokens.set(fixturePath, storageProof?.value ?? '');
    imageFixtures.set(fixturePath, image);

    const readReadyFile = async (id: string, fileScope: typeof scope) => {
      await startWorker();
      const read = () =>
        gql(
          'query ($id: ID!) { currentWorkspace { file(id: $id) { id status filename mimeType size url } } }',
          { ...fileScope, variables: { id } },
        );
      await vi.waitFor(
        async () => {
          const result = await read();
          expectNoGraphQLErrors(result);
          expect(result.body.data.currentWorkspace.file.status).toBe('READY');
        },
        { timeout: 10000, interval: 150 },
      );
      return (await read()).body.data.currentWorkspace.file as {
        id: string;
        url: string;
        mimeType: string;
        size: number;
        filename: string;
      };
    };
    const createImage = async (imageScope: typeof scope) => {
      const result = await gql(
        'mutation ($source: String!) { createWorkspaceFile(input: {originalSource: $source, filename: "screenshot.png"}) { id status url } }',
        { ...imageScope, variables: { source: upload.resourceUrl } },
      );
      expectNoGraphQLErrors(result);
      expect(result.body.data.createWorkspaceFile).toMatchObject({
        status: 'PENDING',
        url: null,
      });
      return await readReadyFile(
        result.body.data.createWorkspaceFile.id as string,
        imageScope,
      );
    };
    const firstImage = await createImage(scope);
    const body = `![Screenshot](${firstImage.url})\n`;
    const createIssueMutation =
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id description } }';
    const creation = await gql(createIssueMutation, {
      ...scope,
      variables: {
        input: {
          title: 'Private screenshot',
          stateId: state.id,
          priority: 0,
          description: body,
        },
      },
    });
    expectNoGraphQLErrors(creation);
    const issueId = creation.body.data.createIssue.id as string;
    const managedDescription = creation.body.data.createIssue
      .description as string;
    const link =
      /\]\((\/api\/files\/[^\s)]+)\)/.exec(managedDescription)?.[1] ?? '';
    const downloadPath = new URL(link, baseUrl).pathname;
    expect(downloadPath).toMatch(
      /^\/api\/files\/files\/\d{4}\/\d{2}\/\d{2}\/.+\.PNG$/,
    );
    const storagePath = downloadPath.replace(
      '/api/files/',
      '/example-uploads/',
    );
    const [{ description }] = await migrationOrm.em.execute<
      { description: string }[]
    >('select description from issue where id = ?', [issueId]);
    const fileId = new URL(link, baseUrl).hash.slice('#file='.length);
    expect(fileId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(basename(storagePath)).toBe(`${fileId}.PNG`);
    expect(description).toBe(`![Screenshot](${downloadPath})\n`);
    const fileQuery =
      'query ($id: ID!) { currentWorkspace { file(id: $id) { id filename mimeType size url isUsed } } }';
    const invalidFile = await gql(fileQuery, {
      ...scope,
      variables: { id: '123' },
    });
    expect(invalidFile.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const file = await gql(fileQuery, { ...scope, variables: { id: fileId } });
    expectNoGraphQLErrors(file);
    expect(file.body.data.currentWorkspace.file).toMatchObject({
      id: fileId,
      mimeType: 'image/png',
      size: image.length,
      isUsed: true,
    });
    expect(file.body.data.currentWorkspace.file.url).toContain(
      `#file=${fileId}`,
    );
    const list = await gql(
      'query { currentWorkspace { files(first: 10) { edges { node { id } } } } }',
      scope,
    );
    expectNoGraphQLErrors(list);
    expect(list.body.data.currentWorkspace.files.edges).toEqual([
      { node: { id: fileId } },
    ]);
    const renamed = await gql(
      'mutation ($id: ID!, $input: UpdateWorkspaceFileInput!) { updateWorkspaceFile(id: $id, input: $input) { id filename alt } }',
      {
        ...scope,
        variables: {
          id: fileId,
          input: { filename: 'screenshot.png', alt: 'Screenshot' },
        },
      },
    );
    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.updateWorkspaceFile).toEqual({
      id: fileId,
      filename: 'screenshot.png',
      alt: 'Screenshot',
    });
    const deleteMutation =
      'mutation ($id: ID!) { deleteWorkspaceFile(id: $id) }';
    const notes = Buffer.from('project note');
    const notesPath = new URL(textUpload.resourceUrl).pathname;
    const notesProof = textUpload.fields.find(
      ({ name }) => name === 'x-amz-meta-storage-upload-token',
    );
    imageFixtures.set(notesPath, notes);
    temporaryImageTokens.set(notesPath, notesProof?.value ?? '');
    const createdFile = await gql(
      'mutation ($input: CreateWorkspaceFileInput!) { createWorkspaceFile(input: $input) { id filename mimeType size url } }',
      {
        ...scope,
        variables: {
          input: {
            originalSource: textUpload.resourceUrl,
            filename: 'notes.txt',
          },
        },
      },
    );
    expectNoGraphQLErrors(createdFile);
    const readyNotes = await readReadyFile(
      createdFile.body.data.createWorkspaceFile.id as string,
      scope,
    );
    expect(readyNotes).toMatchObject({
      filename: 'notes.txt',
      mimeType: 'text/plain',
      size: notes.length,
    });
    const standaloneId = createdFile.body.data.createWorkspaceFile.id as string;
    expect(standaloneId).not.toBe(fileId);
    const scopedEm = migrationOrm.em.fork({
      session: {
        role: 'authenticated',
        variables: { 'app.auth.workspace.id': workspace.id },
      },
    });
    const usageLists = await gql(
      `query {
        currentWorkspace {
          used: files(first: 10, used: true) { edges { node { id isUsed } } }
          unused: files(first: 10, used: false) { edges { node { id isUsed } } }
        }
      }`,
      scope,
    );
    expectNoGraphQLErrors(usageLists);
    expect(usageLists.body.data.currentWorkspace).toEqual({
      used: { edges: [{ node: { id: fileId, isUsed: true } }] },
      unused: { edges: [{ node: { id: standaloneId, isUsed: false } }] },
    });
    const notesUrl = new URL(readyNotes.url, baseUrl);
    expect(basename(notesUrl.pathname)).toBe(`${standaloneId}.txt`);
    const notesRedirect = await request(baseUrl)
      .get(`${notesUrl.pathname}${notesUrl.search}`)
      .expect(302);
    expect(
      new URL(notesRedirect.headers.location).searchParams.get(
        'response-content-disposition',
      ),
    ).toBe('attachment');
    const notesStoragePath = notesUrl.pathname.replace(
      '/api/files/',
      '/example-uploads/',
    );
    blockedFileDeletes.add(notesStoragePath);
    try {
      const deletion = await gql(deleteMutation, {
        ...scope,
        variables: { id: standaloneId },
      });
      expectNoGraphQLErrors(deletion);
      expect(deletion.body.data.deleteWorkspaceFile).toBe(standaloneId);
      await expect(
        runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']),
      ).rejects.toThrow('Could not clean up deleted files');
    } finally {
      blockedFileDeletes.delete(notesStoragePath);
    }
    expect(imageFixtures.has(notesStoragePath)).toBe(true);
    const deletedFile = await gql(fileQuery, {
      ...scope,
      variables: { id: standaloneId },
    });
    expectNoGraphQLErrors(deletedFile);
    expect(deletedFile.body.data.currentWorkspace.file).toBeNull();
    const visibleFiles = await gql(
      'query { currentWorkspace { files(first: 10) { edges { node { id } } } } }',
      scope,
    );
    expectNoGraphQLErrors(visibleFiles);
    expect(visibleFiles.body.data.currentWorkspace.files.edges).toEqual([
      { node: { id: fileId } },
    ]);
    await expect(
      scopedEm.execute(
        "insert into file_reference (id, file_id, workspace_id, owner_type, owner_id) values (?, ?, ?, 'issue', ?)",
        [uuidv7(), standaloneId, workspace.id, issueId],
      ),
    ).rejects.toThrow(/row.level security/i);
    const notesKey = notesStoragePath.replace('/example-uploads/', '');
    expect(
      await migrationOrm.em.execute(
        "select 1 from file where storage_key = ? and status = 'deleting'",
        [notesKey],
      ),
    ).toHaveLength(1);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(imageFixtures.has(notesStoragePath)).toBe(false);
    expect(
      await migrationOrm.em.execute(
        'select 1 from file where storage_key = ?',
        [notesKey],
      ),
    ).toEqual([]);
    const comment = await gql(
      'mutation ($input: CreateCommentInput!) { createComment(input: $input) { id } }',
      { ...scope, variables: { input: { issueId, body: managedDescription } } },
    );
    expectNoGraphQLErrors(comment);
    const commentId = comment.body.data.createComment.id as string;
    expect(
      await migrationOrm.em.execute(
        'select owner_type, owner_id::text as owner_id from file_reference where file_id = ? order by owner_type',
        [fileId],
      ),
    ).toEqual([
      { owner_type: 'comment', owner_id: commentId },
      { owner_type: 'issue', owner_id: issueId },
    ]);

    const updateDescription =
      'mutation ($id: ID!, $description: String!) { updateIssue(id: $id, input: { description: $description }) { id } }';
    expectNoGraphQLErrors(
      await gql(updateDescription, {
        ...scope,
        variables: {
          id: issueId,
          description: `${managedDescription}\n![Second](${(await createImage(scope)).url})`,
        },
      }),
    );
    const ownerFilesQuery = `
      query ($issueId: ID!, $commentId: ID!, $after: String) {
        issue(id: $issueId) {
          files(first: 1, after: $after) {
            edges { node { id } }
            pageInfo { hasNextPage endCursor }
          }
        }
        comment(id: $commentId) {
          files(first: 1) { edges { node { id } } }
        }
      }
    `;
    const ownerIds = { issueId, commentId };
    const firstPage = await gql(ownerFilesQuery, {
      ...scope,
      variables: ownerIds,
    });
    expectNoGraphQLErrors(firstPage);
    const issueFiles = firstPage.body.data.issue.files;
    expect(issueFiles.edges).toHaveLength(1);
    expect(issueFiles.pageInfo.hasNextPage).toBe(true);
    expect(firstPage.body.data.comment.files.edges).toEqual([
      { node: { id: fileId } },
    ]);

    const nextPage = await gql(ownerFilesQuery, {
      ...scope,
      variables: { ...ownerIds, after: issueFiles.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(nextPage);
    const nextFiles = nextPage.body.data.issue.files;
    expect(nextFiles.edges).toHaveLength(1);
    expect(nextFiles.pageInfo.hasNextPage).toBe(false);
    const pagedIds = [
      issueFiles.edges[0].node.id as string,
      nextFiles.edges[0].node.id as string,
    ];
    expect(pagedIds).toContain(fileId);
    expect(new Set(pagedIds).size).toBe(2);
    expectNoGraphQLErrors(
      await gql(updateDescription, {
        ...scope,
        variables: { id: issueId, description: managedDescription },
      }),
    );
    expectNoGraphQLErrors(
      await gql(deleteMutation, {
        ...scope,
        variables: { id: pagedIds.find((id) => id !== fileId) },
      }),
    );

    const read = await gql(
      'query ($issueId: ID!, $commentId: ID!) { issue(id: $issueId) { description } comment(id: $commentId) { body } }',
      { ...scope, variables: { issueId, commentId } },
    );
    expectNoGraphQLErrors(read);
    const signedDescription = read.body.data.issue.description as string;
    const signedBody = read.body.data.comment.body as string;
    for (const content of [signedDescription, signedBody]) {
      expect(content).toContain(`(${downloadPath}?token=`);
    }

    const jwks = await request(baseUrl)
      .get('/.well-known/jwks.json')
      .expect(200);
    await request(baseUrl).get('/api/.well-known/jwks.json').expect(404);
    const [jwk] = jwks.body.keys as (JsonWebKey & { kid: string })[];
    expect(jwks.body.keys).toHaveLength(1);
    expect(jwk).toMatchObject({
      alg: 'Ed25519',
      crv: 'Ed25519',
      use: 'sig',
      kty: 'OKP',
    });
    expect(jwk).not.toHaveProperty('d');

    const apiKeyRead = await gql(
      'query ($issueId: ID!) { issue(id: $issueId) { description } }',
      {
        bearerToken: apiKey.apiKey,
        workspaceId: workspace.id,
        variables: { issueId },
      },
    );
    expectNoGraphQLErrors(apiKeyRead);

    let sessionToken = '';
    for (const [markdown, subject] of [
      [signedBody, `user:${owner.user.id}`],
      [
        apiKeyRead.body.data.issue.description as string,
        `api-key:${apiKey.entity.id}`,
      ],
    ]) {
      const token = /\?token=([.\w-]+)/.exec(markdown)?.[1] ?? '';
      sessionToken ||= token;
      const [header, claims, signature] = token.split('.');
      expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({
        alg: 'Ed25519',
        kid: jwk.kid,
        typ: 'file-download+jwt',
      });
      const payload = JSON.parse(Buffer.from(claims, 'base64url').toString());
      expect(payload).toMatchObject({
        iss: process.env.APP_URL,
        aud: 'file-download',
        sub: subject,
        mimeType: 'image/png',
        key: storagePath.slice('/example-uploads/'.length),
      });
      expect(payload.exp - payload.iat).toBe(86_400);
      expect(
        verify(
          null,
          Buffer.from(`${header}.${claims}`),
          createPublicKey({ key: jwk, format: 'jwk' }),
          Buffer.from(signature, 'base64url'),
        ),
      ).toBe(true);
      const redirect = await request(baseUrl)
        .get(downloadPath)
        .query({ token })
        .expect('Cache-Control', 'no-store')
        .expect(302);
      const location = new URL(redirect.headers.location);
      expect(location.origin).toBe(storageBaseUrl);
      expect(location.pathname).toBe(storagePath);
      expect(location.searchParams.get('response-content-type')).toBe(
        'image/png',
      );
      expect(location.searchParams.get('response-content-disposition')).toBe(
        'inline',
      );
      expect(location.searchParams.get('X-Amz-Signature')).toMatch(
        /^[a-f0-9]{64}$/,
      );
      const signedDate = location.searchParams.get('X-Amz-Date') ?? '';
      expect(signedDate).toMatch(/^\d{8}T\d{6}Z$/);
      const signedAt =
        Date.parse(
          `${signedDate.slice(0, 4)}-${signedDate.slice(4, 6)}-${signedDate.slice(6, 8)}T${signedDate.slice(9, 11)}:${signedDate.slice(11, 13)}:${signedDate.slice(13, 15)}Z`,
        ) / 1000;
      const expiresIn = Number(location.searchParams.get('X-Amz-Expires'));
      expect(expiresIn).toBeGreaterThan(0);
      expect(signedAt + expiresIn).toBe(payload.exp);
      expect(location.searchParams.get('response-cache-control')).toBe(
        'no-store',
      );

      const file = await request(location.origin)
        .get(`${location.pathname}${location.search}`)
        .expect('Cache-Control', 'no-store')
        .expect('Content-Type', 'image/png')
        .expect(200);
      expect(file.body).toEqual(image);
      expect(serverOutput).not.toContain(token);
    }

    const otherWorkspace = await createWorkspace(
      owner,
      'Other image workspace',
    );
    await request(baseUrl)
      .get(downloadPath.replace(/\.png$/i, '.jpg'))
      .query({ token: sessionToken })
      .expect(401);
    await request(baseUrl)
      .get(downloadPath)
      .query({ token: 'invalid' })
      .expect(401);
    await request(baseUrl).get(downloadPath).expect(401);
    const otherScope = { ...scope, workspaceId: otherWorkspace.id };
    const foreignOwnerFiles = await gql(ownerFilesQuery, {
      ...otherScope,
      variables: ownerIds,
    });
    expect(foreignOwnerFiles.body.errors[0]).toMatchObject({
      path: ['issue'],
      extensions: { code: 'NOT_FOUND' },
    });
    expect(foreignOwnerFiles.body.data).toBeNull();
    const foreignCommentFiles = await gql(
      'query ($id: ID!) { comment(id: $id) { files(first: 1) { edges { node { id } } } } }',
      { ...otherScope, variables: { id: commentId } },
    );
    expectNoGraphQLErrors(foreignCommentFiles);
    expect(foreignCommentFiles.body.data.comment).toBeNull();
    const foreignFile = await gql(fileQuery, {
      ...otherScope,
      variables: { id: fileId },
    });
    expectNoGraphQLErrors(foreignFile);
    expect(foreignFile.body.data.currentWorkspace.file).toBeNull();
    const [otherState] = await workspaceStates(otherScope);
    const otherAttachment = await gql(createIssueMutation, {
      ...otherScope,
      variables: {
        input: {
          title: 'Second attachment',
          stateId: otherState.id,
          priority: 0,
          description: `![Screenshot](${(await createImage(otherScope)).url})\n`,
        },
      },
    });
    expectNoGraphQLErrors(otherAttachment);
    const otherDownload = otherAttachment.body.data.createIssue
      .description as string;
    expect(otherDownload).toContain('/api/files/files/');
    expect(otherDownload).not.toContain(downloadPath);
    const otherIssueId = otherAttachment.body.data.createIssue.id as string;
    const otherFileId = /#file=([0-9a-f-]+)/.exec(otherDownload)?.[1] ?? '';
    for (const [ownerId, targetFileId] of [
      [otherIssueId, fileId],
      [issueId, otherFileId],
    ]) {
      await expect(
        migrationOrm.em.transactional(async (em) => {
          await em.execute('set local role authenticated');
          await em.execute(
            "select set_config('app.auth.workspace.id', ?, true)",
            [workspace.id],
          );
          await em.execute(
            `insert into file_reference (id, owner_type, owner_id, file_id, workspace_id)
             values (?, 'issue', ?, ?, ?)`,
            [uuidv7(), ownerId, targetFileId, workspace.id],
          );
        }),
      ).rejects.toMatchObject({ code: '42501' });
    }
    expectNoGraphQLErrors(
      await gql(
        'mutation ($input: CreateCommentInput!) { createComment(input: $input) { id } }',
        {
          ...otherScope,
          variables: { input: { issueId: otherIssueId, body: otherDownload } },
        },
      ),
    );
    const removeIssue =
      'mutation ($id: ID!, $permanent: Boolean!) { deleteIssue(id: $id, permanentlyDelete: $permanent) }';
    for (const permanent of [false, true]) {
      expectNoGraphQLErrors(
        await gql(removeIssue, {
          ...otherScope,
          variables: { id: otherIssueId, permanent },
        }),
      );
      const usage = await gql(fileQuery, {
        ...otherScope,
        variables: { id: otherFileId },
      });
      expectNoGraphQLErrors(usage);
      expect(usage.body.data.currentWorkspace.file.isUsed).toBe(!permanent);
    }
    expectNoGraphQLErrors(
      await gql(deleteMutation, {
        ...otherScope,
        variables: { id: otherFileId },
      }),
    );
    const placeholder = '![Screenshot](/api/files/404)\n';
    for (const foreignImage of [signedBody, description]) {
      const copied = await gql(createIssueMutation, {
        ...otherScope,
        variables: {
          input: {
            title: 'Foreign image',
            stateId: otherState.id,
            priority: 0,
            description: foreignImage,
          },
        },
      });
      expectNoGraphQLErrors(copied);
      expect(copied.body.data.createIssue.description).toBe(placeholder);
    }
    const updateDrafts = `mutation ($issueId: ID!, $commentId: ID!, $issue: UpdateIssueInput!, $comment: UpdateCommentInput!) {
        updateIssue(id: $issueId, input: $issue) { id }
        updateComment(id: $commentId, input: $comment) { id }
      }`;
    const saved = await gql(updateDrafts, {
      ...scope,
      variables: {
        issueId,
        commentId,
        issue: { description: signedDescription },
        comment: { body: signedBody },
      },
    });
    expectNoGraphQLErrors(saved);
    expect(
      await migrationOrm.em.execute(
        'select description from issue where id = ?',
        [issueId],
      ),
    ).toEqual([{ description }]);
    expect(
      await migrationOrm.em.execute('select body from comment where id = ?', [
        commentId,
      ]),
    ).toEqual([{ body: description }]);
    expectNoGraphQLErrors(
      await gql(deleteMutation, {
        ...scope,
        variables: { id: fileId.toUpperCase() },
      }),
    );
    const missingImage = await gql(
      'query ($issueId: ID!, $commentId: ID!) { issue(id: $issueId) { description files(first: 1) { edges { node { id } } } } comment(id: $commentId) { body files(first: 1) { edges { node { id } } } } }',
      { ...scope, variables: ownerIds },
    );
    expectNoGraphQLErrors(missingImage);
    expect(missingImage.body.data).toEqual({
      issue: { description: placeholder, files: { edges: [] } },
      comment: { body: placeholder, files: { edges: [] } },
    });
    const missingFile = await gql(fileQuery, {
      ...scope,
      variables: { id: fileId },
    });
    expectNoGraphQLErrors(missingFile);
    expect(missingFile.body.data.currentWorkspace.file).toBeNull();
    const redirect = await request(baseUrl)
      .get(downloadPath)
      .query({ token: sessionToken })
      .expect(302);
    const remainingReferences = () =>
      migrationOrm.em.execute(
        'select id from file_reference where file_id = ?',
        [fileId],
      );
    expect(await remainingReferences()).toHaveLength(2);
    expect((await fetch(redirect.headers.location)).status).toBe(200);

    const edited = 'Edited while the image was being deleted.\n\n';
    const savedDrafts = await gql(updateDrafts, {
      ...scope,
      variables: {
        ...ownerIds,
        issue: { description: edited + signedDescription },
        comment: { body: edited + signedBody },
      },
    });
    expectNoGraphQLErrors(savedDrafts);
    expect(
      await migrationOrm.em.execute(
        'select i.description, c.body from issue i join comment c on c.issue_id = i.id where i.id = ? and c.id = ?',
        [issueId, commentId],
      ),
    ).toEqual([
      { description: edited + placeholder, body: edited + placeholder },
    ]);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(await remainingReferences()).toHaveLength(0);
    expect((await fetch(redirect.headers.location)).status).toBe(404);

    const workspaceFile = await gql(
      'mutation ($source: String!) { createWorkspaceFile(input: { originalSource: $source }) { id url } }',
      { ...scope, variables: { source: textUpload.resourceUrl } },
    );
    expectNoGraphQLErrors(workspaceFile);
    const workspaceFilePath = new URL(
      (
        await readReadyFile(
          workspaceFile.body.data.createWorkspaceFile.id as string,
          scope,
        )
      ).url,
      baseUrl,
    ).pathname.replace('/api/files/', '/example-uploads/');
    const workspaceFileKey = workspaceFilePath.replace('/example-uploads/', '');
    expect(
      await scopedEm.execute(
        'delete from file where storage_key = ? returning id',
        [workspaceFileKey],
      ),
    ).toEqual([]);
    await expect(
      scopedEm.execute(
        'update file set workspace_id = null where storage_key = ?',
        [workspaceFileKey],
      ),
    ).rejects.toThrow(/row.level security/i);
    expectNoGraphQLErrors(
      await gql('mutation ($id: ID!) { deleteWorkspace(id: $id) { id } }', {
        ...scope,
        variables: { id: workspace.id },
      }),
    );
    blockedFileDeletes.add(workspaceFilePath);
    try {
      await expect(
        runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']),
      ).rejects.toThrow('Could not clean up deleted files');
    } finally {
      blockedFileDeletes.delete(workspaceFilePath);
    }
    expect(imageFixtures.has(workspaceFilePath)).toBe(true);
    expect(
      await migrationOrm.em.execute(
        'select workspace_id, status from file where storage_key = ?',
        [workspaceFileKey],
      ),
    ).toEqual([{ workspace_id: null, status: 'ready' }]);
    expect(
      await scopedEm.execute('select id from file where storage_key = ?', [
        workspaceFileKey,
      ]),
    ).toEqual([]);
    await runRetentionSchedules(['FileRetentionScheduler.purgeDeletedFiles']);
    expect(imageFixtures.has(workspaceFilePath)).toBe(false);
    expect(
      await migrationOrm.em.execute(
        'select 1 from file where storage_key = ?',
        [workspaceFileKey],
      ),
    ).toEqual([]);

    imageFixtures.delete(fixturePath);
    temporaryImageTokens.delete(fixturePath);
    imageFixtures.delete(notesPath);
    temporaryImageTokens.delete(notesPath);
  });

  it('scopes issue comments and protects author edits', async () => {
    const owner = await createAuthenticatedUser('Comment workspace owner');
    const author = await createAuthenticatedUser('Comment author');
    const peer = await createAuthenticatedUser('Other commenter');
    const workspace = await createWorkspace(owner, 'Comment workspace');
    const foreign = await createWorkspace(author, 'Foreign comment workspace');
    const member = await addWorkspaceMember(owner, workspace.id, author.email);
    await addWorkspaceMember(owner, workspace.id, peer.email);
    const ownerScope = { cookies: owner.cookies, workspaceId: workspace.id };
    const authorScope = { cookies: author.cookies, workspaceId: workspace.id };
    const peerScope = { cookies: peer.cookies, workspaceId: workspace.id };
    const foreignScope = { cookies: author.cookies, workspaceId: foreign.id };
    const [state] = await workspaceStates(ownerScope);
    const issue = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...ownerScope,
        variables: {
          input: {
            title: 'Issue with comments',
            stateId: state.id,
            priority: 0,
          },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    const issueId = issue.body.data.createIssue.id as string;
    const create = (scope: typeof ownerScope) =>
      gql(
        'mutation ($input: CreateCommentInput!) { createComment(input: $input) { id body createdBy { id } issue { id state { id } } } }',
        {
          ...scope,
          variables: { input: { issueId, body: '**Initial comment**' } },
        },
      );
    expect((await create(foreignScope)).body.errors[0].extensions.code).toBe(
      'NOT_FOUND',
    );
    const created = await create(authorScope);
    expectNoGraphQLErrors(created);
    expect(created.body.data.createComment).toMatchObject({
      body: '**Initial comment**',
      createdBy: { id: member.id },
      issue: { id: issueId, state: { id: state.id } },
    });
    const id = created.body.data.createComment.id as string;
    const edit = (scope: typeof ownerScope) =>
      gql(
        'mutation ($id: ID!, $input: UpdateCommentInput!) { updateComment(id: $id, input: $input) { body } }',
        {
          ...scope,
          variables: {
            id,
            input: {
              body: 'Edited comment',
            },
          },
        },
      );
    expect((await edit(peerScope)).body.errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );
    expect((await edit(foreignScope)).body.errors[0].extensions.code).toBe(
      'NOT_FOUND',
    );
    const edited = await edit(authorScope);
    expectNoGraphQLErrors(edited);
    expect(edited.body.data.updateComment).toEqual({
      body: 'Edited comment',
    });
    const comments = await gql(
      'query ($id: ID!) { issue(id: $id) { comments(first: 1) { edges { node { id body } } } } }',
      { ...peerScope, variables: { id: issueId } },
    );
    expectNoGraphQLErrors(comments);
    expect(comments.body.data.issue.comments.edges).toEqual([
      { node: { id, body: 'Edited comment' } },
    ]);
    const remove = (scope: typeof ownerScope) =>
      gql('mutation ($id: ID!) { deleteComment(id: $id) }', {
        ...scope,
        variables: { id },
      });
    expect((await remove(peerScope)).body.errors[0].extensions.code).toBe(
      'FORBIDDEN',
    );
    expectNoGraphQLErrors(await remove(ownerScope));
    const gone = await gql('query ($id: ID!) { comment(id: $id) { id } }', {
      ...authorScope,
      variables: { id },
    });
    expectNoGraphQLErrors(gone);
    expect(gone.body.data.comment).toBeNull();
  });

  it('isolates project archives, issue assignments and filters, and workflow changes by workspace', async () => {
    const owner = await createAuthenticatedUser('Workflow owner');
    const peer = await createAuthenticatedUser('Workflow member');
    const home = await createWorkspace(owner, 'Workflow home');
    const foreign = await createWorkspace(owner, 'Workflow outside');
    const assignee = await addWorkspaceMember(owner, home.id, peer.email);
    const scope = { workspaceId: home.id, cookies: owner.cookies };
    const outside = { workspaceId: foreign.id, cookies: owner.cookies };
    const foreignMembership = await gql(
      'query { currentWorkspaceMember { id } }',
      outside,
    );
    const foreignId = foreignMembership.body.data.currentWorkspaceMember
      .id as string;
    const states = await workspaceStates(scope);
    const todo = states.find((state) => state.type === 'UNSTARTED');
    assert.ok(todo, 'Expected the default Todo workflow state');
    const createState =
      'mutation ($input: CreateWorkflowStateInput!) { createWorkflowState(input: $input) { id name type color description createdAt updatedAt archivedAt } }';
    const input = {
      type: 'UNSTARTED',
      name: 'Ready for review',
      color: '#2563eb',
      description: 'Ready for a first review.',
    };
    const refused = await gql(createState, {
      workspaceId: home.id,
      cookies: peer.cookies,
      variables: { input },
    });
    expect(refused.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    const created = await gql(createState, { ...scope, variables: { input } });
    expectNoGraphQLErrors(created);
    const stateId = created.body.data.createWorkflowState.id as string;
    expect(created.body.data.createWorkflowState).toMatchObject({
      color: input.color,
      description: input.description,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      archivedAt: null,
    });
    const updateState =
      'mutation ($id: ID!, $input: UpdateWorkflowStateInput!) { updateWorkflowState(id: $id, input: $input) { id name color description createdAt updatedAt } }';
    const rename = { id: stateId, input: { name: 'Ready', description: null } };
    expect(
      (await gql(updateState, { ...outside, variables: rename })).body
        .errors?.[0].extensions.code,
    ).toBe('NOT_FOUND');
    const renamed = await gql(updateState, { ...scope, variables: rename });
    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.updateWorkflowState).toMatchObject({
      color: input.color,
      description: null,
      createdAt: created.body.data.createWorkflowState.createdAt,
    });
    expect(
      Date.parse(renamed.body.data.updateWorkflowState.updatedAt),
    ).toBeGreaterThan(
      Date.parse(created.body.data.createWorkflowState.updatedAt),
    );
    const move =
      'mutation ($id: ID!, $input: MoveWorkflowStateInput!) { moveWorkflowState(id: $id, input: $input) { id position } }';
    const moved = await gql(move, {
      ...scope,
      variables: { id: stateId, input: { beforeId: todo.id } },
    });
    expectNoGraphQLErrors(moved);
    expect(moved.body.data.moveWorkflowState).toEqual({
      id: stateId,
      position: expect.any(String),
    });
    const otherType = states.find(({ type }) => type === 'BACKLOG');
    const invalidMove = await gql(move, {
      ...scope,
      variables: { id: stateId, input: { beforeId: otherType?.id } },
    });
    expect(invalidMove.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    expect(
      (await workspaceStates(scope))
        .filter(({ type }) => type === 'UNSTARTED')
        .map(({ name }) => name),
    ).toEqual(['Ready', 'Todo']);
    const repeatedMove = await gql(move, {
      ...scope,
      variables: { id: stateId, input: { beforeId: todo.id } },
    });
    expectNoGraphQLErrors(repeatedMove);
    expect(repeatedMove.body.data.moveWorkflowState).toEqual(
      moved.body.data.moveWorkflowState,
    );
    const movedAfter = await gql(move, {
      ...scope,
      variables: { id: stateId, input: { afterId: todo.id } },
    });
    expectNoGraphQLErrors(movedAfter);
    expect(
      (await workspaceStates(scope))
        .filter(({ type }) => type === 'UNSTARTED')
        .map(({ name }) => name),
    ).toEqual(['Todo', 'Ready']);

    // Adjacent Base 94 digits require an extra character between them.
    await migrationOrm.em.execute(
      'update workflow_state set position = ? where workspace_id = ? and id = ?',
      ['!"', home.id, otherType?.id],
    );
    await migrationOrm.em.execute(
      'update workflow_state set position = ? where workspace_id = ? and id = ?',
      ['!#', home.id, stateId],
    );
    const positionsQuery =
      'select id::text, position from workflow_state where workspace_id = ? order by id';
    const beforeMove = await migrationOrm.em.execute<
      { id: string; position: string }[]
    >(positionsQuery, [home.id]);
    const movedBetween = await gql(move, {
      ...scope,
      variables: { id: todo.id, input: { beforeId: stateId } },
    });
    expectNoGraphQLErrors(movedBetween);
    expect(movedBetween.body.data.moveWorkflowState).toEqual({
      id: todo.id,
      position: '!"P',
    });
    expect(await migrationOrm.em.execute(positionsQuery, [home.id])).toEqual(
      beforeMove.map((item) =>
        item.id === todo.id ? { ...item, position: '!"P' } : item,
      ),
    );
    expect((await workspaceStates(scope)).map(({ name }) => name)).toEqual([
      'Backlog',
      'Todo',
      'Ready',
      'In progress',
      'Done',
      'Canceled',
    ]);
    const firstPage = await gql(
      'query { selectedWorkspace { states(first: 2, orderBy: { field: POSITION, direction: ASC }) { edges { node { name position } } pageInfo { endCursor } } } }',
      scope,
    );
    expectNoGraphQLErrors(firstPage);
    const page = firstPage.body.data.selectedWorkspace.states;
    expect(page.edges).toEqual([
      { node: { name: 'Backlog', position: '!"' } },
      { node: { name: 'Todo', position: '!"P' } },
    ]);
    const nextPage = await gql(
      'query ($after: String!) { selectedWorkspace { states(first: 2, after: $after, orderBy: { field: POSITION, direction: ASC }) { edges { node { name } } } } }',
      { ...scope, variables: { after: page.pageInfo.endCursor } },
    );
    expectNoGraphQLErrors(nextPage);
    expect(
      nextPage.body.data.selectedWorkspace.states.edges.map(
        ({ node }: { node: { name: string } }) => node.name,
      ),
    ).toEqual(['Ready', 'In progress']);

    for (const [type, name] of [
      ['TRIAGE', 'Triage'],
      ['DUPLICATE', 'Duplicate'],
    ] as const) {
      const response = await gql(createState, {
        ...scope,
        variables: { input: { type, name } },
      });
      expectNoGraphQLErrors(response);
      expect(response.body.data.createWorkflowState).toMatchObject({
        type,
        name,
      });
    }
    const orderedTypes = (await workspaceStates(scope)).map(({ type }) => type);
    expect(orderedTypes.at(0)).toBe('TRIAGE');
    expect(orderedTypes.at(-1)).toBe('DUPLICATE');

    const backlogState = states.find((state) => state.type === 'BACKLOG');
    const inProgressState = states.find((state) => state.type === 'STARTED');
    const doneState = states.find((state) => state.type === 'COMPLETED');
    const canceledState = states.find((state) => state.type === 'CANCELED');
    assert.ok(
      backlogState && inProgressState && doneState && canceledState,
      'Expected default workflow states',
    );
    const project = await gql(
      'mutation { createProject(input: { name: "Launch" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(project);
    const projectId = project.body.data.createProject.id as string;
    const issueCreate =
      'mutation($input: CreateIssueInput!) { createIssue(input: $input) { id estimate dueAt startedAt completedAt canceledAt assignee { id } } }';
    const fields = {
      title: 'Review 100% rollout',
      priority: 0,
      estimate: 5,
      dueAt: '2027-02-28T23:30:45.123-08:00',
      stateId,
      projectId,
    };
    for (const badEstimate of [0, -1, 101]) {
      const invalidEstimate = await gql(issueCreate, {
        ...scope,
        variables: { input: { ...fields, estimate: badEstimate } },
      });
      expect(invalidEstimate.body.errors?.[0].extensions.code).toBe(
        'BAD_USER_INPUT',
      );
    }
    const wrongAssignee = await gql(issueCreate, {
      ...scope,
      variables: { input: { ...fields, assigneeId: foreignId } },
    });
    expect(wrongAssignee.body.errors?.[0].extensions.code).toBe('BAD_REQUEST');
    const issue = await gql(issueCreate, {
      ...scope,
      variables: { input: { ...fields, assigneeId: assignee.id } },
    });
    expectNoGraphQLErrors(issue);
    const issueId = issue.body.data.createIssue.id as string;
    expect(issue.body.data.createIssue).toEqual({
      id: issueId,
      estimate: 5,
      dueAt: '2027-03-01T07:30:45.123Z',
      startedAt: null,
      completedAt: null,
      canceledAt: null,
      assignee: { id: assignee.id },
    });
    await expect(
      migrationOrm.em.execute('update issue set estimate = 0 where id = ?', [
        issueId,
      ]),
    ).rejects.toThrow('issue_estimate_check');
    const started = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { estimate startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { stateId: inProgressState.id } },
      },
    );
    expectNoGraphQLErrors(started);
    expect(started.body.data.updateIssue).toEqual({
      estimate: 5,
      startedAt: expect.any(String),
      completedAt: null,
      canceledAt: null,
    });
    const startedAt = started.body.data.updateIssue.startedAt as string;
    const completed = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { estimate startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { stateId: doneState.id } },
      },
    );
    expectNoGraphQLErrors(completed);
    expect(completed.body.data.updateIssue).toEqual({
      estimate: 5,
      startedAt,
      completedAt: expect.any(String),
      canceledAt: null,
    });
    const reopened = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { stateId: inProgressState.id } },
      },
    );
    expectNoGraphQLErrors(reopened);
    expect(reopened.body.data.updateIssue).toEqual({
      startedAt,
      completedAt: null,
      canceledAt: null,
    });
    const canceled = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { stateId: canceledState.id } },
      },
    );
    expectNoGraphQLErrors(canceled);
    expect(canceled.body.data.updateIssue).toEqual({
      startedAt,
      completedAt: null,
      canceledAt: expect.any(String),
    });
    const resetBacklog = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { stateId: backlogState.id } },
      },
    );
    expectNoGraphQLErrors(resetBacklog);
    expect(resetBacklog.body.data.updateIssue).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: null,
    });
    const directCanceled = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { startedAt completedAt canceledAt } }',
      {
        ...scope,
        variables: { id: issueId, input: { stateId: canceledState.id } },
      },
    );
    expectNoGraphQLErrors(directCanceled);
    expect(directCanceled.body.data.updateIssue).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: expect.any(String),
    });
    const preservedCanceledAt = directCanceled.body.data.updateIssue
      .canceledAt as string;
    const archivedIssue = await gql(
      'mutation ($id: ID!) { archiveIssue(id: $id) { startedAt completedAt canceledAt } }',
      { ...scope, variables: { id: issueId } },
    );
    expectNoGraphQLErrors(archivedIssue);
    expect(archivedIssue.body.data.archiveIssue).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: preservedCanceledAt,
    });
    const unarchivedIssue = await gql(
      'mutation ($id: ID!) { unarchiveIssue(id: $id) { startedAt completedAt canceledAt } }',
      { ...scope, variables: { id: issueId } },
    );
    expectNoGraphQLErrors(unarchivedIssue);
    expect(unarchivedIssue.body.data.unarchiveIssue).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: preservedCanceledAt,
    });
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { startedAt completedAt canceledAt } }',
        {
          ...scope,
          variables: { id: issueId, input: { stateId } },
        },
      ),
    );
    const rollout100xRes = await gql(issueCreate, {
      ...scope,
      variables: {
        input: { ...fields, title: 'Review 100x rollout', projectId: null },
      },
    });
    expectNoGraphQLErrors(rollout100xRes);
    const rollout100xId = rollout100xRes.body.data.createIssue.id as string;
    const label = await gql(
      'mutation { createLabel(input: { name: "Release", color: "#2563eb" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(label);
    const labelId = label.body.data.createLabel.id as string;
    expectNoGraphQLErrors(
      await gql(
        'mutation ($input: SetIssueLabelsInput!) { setIssueLabels(input: $input) { id } }',
        {
          ...scope,
          variables: { input: { issueId, labelIds: [labelId] } },
        },
      ),
    );
    const stateIssues = await gql(
      'query ($filter: IssueFilter, $query: String) { selectedWorkspace { states(first: 10) { edges { node { id issues(first: 1, filter: $filter, query: $query) { edges { node { id } } } } } } } }',
      {
        ...scope,
        variables: { filter: { labelId }, query: '100%' },
      },
    );
    expectNoGraphQLErrors(stateIssues);
    const statePages = stateIssues.body.data.selectedWorkspace.states.edges as {
      node: { id: string; issues: { edges: { node: { id: string } }[] } };
    }[];
    expect(
      statePages.flatMap(({ node }) =>
        node.issues.edges.map((edge) => ({
          stateId: node.id,
          issueId: edge.node.id,
        })),
      ),
    ).toEqual([{ stateId, issueId }]);
    const filter =
      'query ($filter: IssueFilter, $query: String) { issues(first: 10, filter: $filter, query: $query) { edges { node { id } } } issuesCount(filter: $filter, query: $query) { count } }';
    for (const [query, issueFilter, ids] of [
      ['100%', null, [issueId]],
      ['rollout', { labelId }, [issueId]],
      ['#1', { labelId }, [issueId]],
      ['#1', { labelId: randomUUID() }, []],
      ['% missing', { labelId }, []],
    ] as const) {
      const matches = await gql(filter, {
        ...scope,
        variables: { filter: issueFilter, query },
      });
      expectNoGraphQLErrors(matches);
      expect(matches.body.data.issues.edges).toEqual(
        ids.map((id) => ({ node: { id } })),
      );
      expect(matches.body.data.issuesCount.count).toBe(ids.length);
    }

    // Verify multi-dimensional filtering, full-text search across Issue/Project/Comment, sorting, and label ACLs.
    const secondIssueRes = await gql(issueCreate, {
      ...scope,
      variables: {
        input: {
          title: 'Plan capacity',
          description: 'Runbook notes for database failover',
          priority: 1,
          estimate: 8,
          dueAt: '2027-01-15T12:00:00.000Z',
          stateId: inProgressState.id,
          projectId: null,
          assigneeId: null,
        },
      },
    });
    expectNoGraphQLErrors(secondIssueRes);
    const secondIssueId = secondIssueRes.body.data.createIssue.id as string;

    for (const [variables, expectedIds] of [
      [{ query: 'failover' }, [secondIssueId]],
      [{ query: 'stateType:"STARTED" failover' }, [secondIssueId]],
      [{ query: 'priority: 1' }, [secondIssueId]],
      [{ query: 'estimate:>=8' }, [secondIssueId]],
      [{ filter: { stateType: { $in: ['STARTED'] } } }, [secondIssueId]],
      [
        { filter: { assigneeId: { $eq: null } } },
        [secondIssueId, rollout100xId],
      ],
      [{ filter: { assigneeId: assignee.id, stateId } }, [issueId]],
      [{ filter: { projectId: { $eq: null }, priority: 1 } }, [secondIssueId]],
      [{ filter: { estimate: { $gte: 8 } } }, [secondIssueId]],
      [
        { filter: { labelId: { $ne: labelId } } },
        [secondIssueId, rollout100xId],
      ],
      [{ filter: { labelId: { $eq: null } } }, [secondIssueId, rollout100xId]],
      [
        {
          filter: {
            createdById: { $ne: null },
            dueAt: { $lt: '2027-02-01T00:00:00.000Z' },
          },
        },
        [secondIssueId],
      ],
    ] as const) {
      const filtered = await gql(filter, { ...scope, variables });
      expectNoGraphQLErrors(filtered);
      expect(filtered.body.data.issues.edges).toEqual(
        expectedIds.map((id) => ({ node: { id } })),
      );
      expect(filtered.body.data.issuesCount.count).toBe(expectedIds.length);
    }

    const sortedByEstimate = await gql(
      'query { issues(first: 10, orderBy: { field: ESTIMATE, direction: DESC }) { edges { node { id estimate } } } }',
      scope,
    );
    expectNoGraphQLErrors(sortedByEstimate);
    expect(
      sortedByEstimate.body.data.issues.edges.map(
        ({ node }: { node: { id: string } }) => node.id,
      )[0],
    ).toBe(secondIssueId);

    for (const badVars of [
      { filter: { stateId: 'not-a-uuid' } },
      { filter: { stateType: 'INVALID_CATEGORY' } },
      { filter: { priority: 999999999999 } },
      { filter: { labelId: 'not-a-uuid' } },
      { query: 'stateType:"INVALID_CATEGORY"' },
      { query: 'priority:1.5' },
      { query: 'number:1e20' },
      { query: 'priority:"999999999999"' },
      { query: 'stateId:"null"' },
      { query: `stateId:"${issueId}\\"not-a-uuid"` },
    ]) {
      const invalidFilterRes = await gql(filter, {
        ...scope,
        variables: badVars,
      });
      expect(invalidFilterRes.body.errors?.[0].extensions.code).toBe(
        'BAD_USER_INPUT',
      );
    }

    const issueOnlyKey = await createWorkspaceApiKey(owner, home.id, {
      name: 'Issue manager without label read',
      permissions: ['ISSUE__MANAGE'],
    });
    for (const labelAttempt of [
      { filter: { labelId } },
      { query: `labelId:${labelId}` },
    ]) {
      const denied = await gql(filter, {
        workspaceId: home.id,
        bearerToken: issueOnlyKey.apiKey,
        variables: labelAttempt,
      });
      expect(denied.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }

    const commentCreated = await gql(
      'mutation ($input: CreateCommentInput!) { createComment(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: {
            issueId: secondIssueId,
            body: 'Investigated primary failover telemetry',
          },
        },
      },
    );
    expectNoGraphQLErrors(commentCreated);
    const commentId = commentCreated.body.data.createComment.id as string;
    const commentSearch = await gql(
      'query ($id: ID!, $q: String!) { issue(id: $id) { comments(first: 10, query: $q) { edges { node { id } } } } }',
      { ...scope, variables: { id: secondIssueId, q: 'telemetry' } },
    );
    expectNoGraphQLErrors(commentSearch);
    expect(commentSearch.body.data.issue.comments.edges).toEqual([
      { node: { id: commentId } },
    ]);
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!, $input: UpdateCommentInput!) { updateComment(id: $id, input: $input) { id } }',
        {
          ...scope,
          variables: {
            id: commentId,
            input: { body: 'Resolved replica latency spike' },
          },
        },
      ),
    );
    const updatedCommentSearch = await gql(
      'query ($id: ID!, $old: String!, $fresh: String!) { issue(id: $id) { stale: comments(first: 10, query: $old) { edges { node { id } } } updated: comments(first: 10, query: $fresh) { edges { node { id } } } } }',
      {
        ...scope,
        variables: { id: secondIssueId, old: 'telemetry', fresh: 'replica' },
      },
    );
    expectNoGraphQLErrors(updatedCommentSearch);
    expect(updatedCommentSearch.body.data.issue).toEqual({
      stale: { edges: [] },
      updated: { edges: [{ node: { id: commentId } }] },
    });

    const projectSearchRes = await gql(
      'query ($q: String!) { projects(first: 10, query: $q) { edges { node { id } } } projectsCount(query: $q) { count } }',
      { ...scope, variables: { q: 'Launch' } },
    );
    expectNoGraphQLErrors(projectSearchRes);
    expect(projectSearchRes.body.data.projects.edges).toEqual([
      { node: { id: projectId } },
    ]);
    expect(projectSearchRes.body.data.projectsCount.count).toBe(1);
    const cleared = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { assignee { id } dueAt estimate } }',
      {
        ...scope,
        variables: {
          id: issueId,
          input: { assigneeId: null, dueAt: null, estimate: null },
        },
      },
    );
    expectNoGraphQLErrors(cleared);
    expect(cleared.body.data.updateIssue).toEqual({
      assignee: null,
      dueAt: null,
      estimate: null,
    });

    const edit =
      'mutation ($id: ID!, $input: UpdateProjectInput!) { updateProject(id: $id, input: $input) { name } }';
    const change = {
      id: projectId,
      input: {
        name: 'Updated launch',
        description: 'PostgreSQL search rollout',
      },
    };
    expectNoGraphQLErrors(await gql(edit, { ...scope, variables: change }));
    const editedProjectSearch = await gql(
      'query ($q: String!) { projects(first: 10, query: $q) { edges { node { id } } } projectsCount(query: $q) { count } }',
      { ...scope, variables: { q: 'PostgreSQL' } },
    );
    expectNoGraphQLErrors(editedProjectSearch);
    expect(editedProjectSearch.body.data.projects.edges).toEqual([
      { node: { id: projectId } },
    ]);
    expect(editedProjectSearch.body.data.projectsCount.count).toBe(1);
    const archive =
      'mutation ($id: ID!) { archiveProject(id: $id) { archivedAt archivedBy { id } trashedAt } }';
    expect(
      (await gql(archive, { ...outside, variables: { id: projectId } })).body
        .errors?.[0].extensions.code,
    ).toBe('NOT_FOUND');
    const archived = await gql(archive, {
      ...scope,
      variables: { id: projectId },
    });
    expectNoGraphQLErrors(archived);
    expect(archived.body.data.archiveProject).toEqual({
      archivedAt: expect.any(String),
      archivedBy: { id: expect.any(String) },
      trashedAt: null,
    });
    expect(
      (await gql(edit, { ...scope, variables: change })).body.errors?.[0]
        .extensions.code,
    ).toBe('CONFLICT');
    const visibility = await gql(
      'query { active: projectsCount { count } all: projectsCount(includeArchived: true) { count } }',
      scope,
    );
    expectNoGraphQLErrors(visibility);
    expect(visibility.body.data).toEqual({
      active: { count: 0 },
      all: { count: 1 },
    });
    const restored = await gql(
      'mutation ($id: ID!) { unarchiveProject(id: $id) { archivedAt trashedAt issues(first: 10) { edges { node { id } } } } }',
      {
        ...scope,
        variables: { id: projectId },
      },
    );
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.unarchiveProject).toEqual({
      archivedAt: null,
      trashedAt: null,
      issues: { edges: [{ node: { id: issueId } }] },
    });
  });

  it('initializes states and assigns concurrent issue numbers within the selected workspace', async () => {
    const owner = await createAuthenticatedUser('Workspace issue owner');
    const alphaSlug = 'issue-sequence-alpha';
    const betaSlug = 'issue-sequence-beta';
    const alpha = await createWorkspace(
      owner,
      'Issue sequence alpha',
      alphaSlug,
    );
    await createWorkspace(owner, 'Issue sequence beta', betaSlug);
    const alphaScope = { workspaceId: alpha.id, cookies: owner.cookies };
    const betaScope = { workspaceId: betaSlug, cookies: owner.cookies };
    const [alphaStates, betaStates] = await Promise.all([
      workspaceStates(alphaScope),
      workspaceStates(betaScope),
    ]);
    const expectedNames = [
      'Backlog',
      'Todo',
      'In progress',
      'Done',
      'Canceled',
    ];
    expect(alphaStates.map(({ name }) => name)).toEqual(expectedNames);
    expect(betaStates.map(({ name }) => name)).toEqual(expectedNames);
    expect(
      new Set([...alphaStates, ...betaStates].map(({ id }) => id)).size,
    ).toBe(10);

    const page = `query ($after: String) {
      selectedWorkspace { states(first: 2, after: $after) {
        edges { node { id } } pageInfo { endCursor hasNextPage }
      } }
    }`;
    const first = await gql(page, betaScope);
    expectNoGraphQLErrors(first);
    const states = first.body.data.selectedWorkspace.states;
    expect(states.edges).toEqual(
      betaStates.slice(0, 2).map(({ id }) => ({ node: { id } })),
    );
    expect(states.pageInfo.hasNextPage).toBe(true);
    const next = await gql(page, {
      ...betaScope,
      variables: { after: states.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(next);
    expect(next.body.data.selectedWorkspace.states.edges).toEqual(
      betaStates.slice(2, 4).map(({ id }) => ({ node: { id } })),
    );

    const createIssue = (
      scope: typeof alphaScope,
      stateId: string,
      title: string,
    ) =>
      gql(
        'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id number title state { id } } }',
        { ...scope, variables: { input: { stateId, title, priority: 0 } } },
      );
    const invalid = await createIssue(
      alphaScope,
      betaStates[0].id,
      'Foreign state',
    );
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const created = await Promise.all(
      Array.from({ length: 6 }, (_, n) =>
        createIssue(
          { ...alphaScope, workspaceId: n % 2 ? alpha.id : alphaSlug },
          alphaStates[0].id,
          `Alpha issue ${n}`,
        ),
      ),
    );
    created.forEach(expectNoGraphQLErrors);
    expect(
      created
        .map((result) => result.body.data.createIssue.number as number)
        .sort(),
    ).toEqual([1, 2, 3, 4, 5, 6]);
    const foreign = await createIssue(
      betaScope,
      betaStates[0].id,
      'Beta issue',
    );
    expectNoGraphQLErrors(foreign);
    expect(foreign.body.data.createIssue.number).toBe(1);
    const id = foreign.body.data.createIssue.id as string;
    await expect(
      migrationOrm.em.execute('update issue set state_id = ? where id = ?', [
        alphaStates[0].id,
        id,
      ]),
    ).rejects.toThrow('issue_workspace_state_foreign');
    const list =
      'query { issues(first: 30) { edges { node { title } } } issuesCount { count } }';
    const betaList = await gql(list, betaScope);
    expectNoGraphQLErrors(betaList);
    expect(betaList.body.data).toEqual({
      issues: { edges: [{ node: { title: 'Beta issue' } }] },
      issuesCount: { count: 1 },
    });
    const read = 'query ($id: ID!) { issue(id: $id) { title } }';
    const edit =
      'mutation ($id: ID!) { updateIssue(id: $id, input: { title: "Updated" }) { title } }';
    for (const workspaceId of [alpha.id, alphaSlug]) {
      for (const operation of [read, edit]) {
        const denied = await gql(operation, {
          ...alphaScope,
          workspaceId,
          variables: { id },
        });
        expect(denied.body.errors[0].extensions.code).toBe('NOT_FOUND');
      }
    }
    const updated = await gql(edit, { ...betaScope, variables: { id } });
    expectNoGraphQLErrors(updated);
    expect(updated.body.data.updateIssue.title).toBe('Updated');
    expectNoGraphQLErrors(
      await gql(
        'mutation ($id: ID!) { deleteIssue(id: $id, permanentlyDelete: true) }',
        { ...betaScope, variables: { id } },
      ),
    );
    const nextNumber = await createIssue(
      betaScope,
      betaStates[0].id,
      'New beta issue',
    );
    expectNoGraphQLErrors(nextNumber);
    expect(nextNumber.body.data.createIssue.number).toBe(2);
  });

  it('moves issues by workspace position without changing issue numbers', async () => {
    const owner = await createAuthenticatedUser('Issue order owner');
    const workspace = await createWorkspace(owner, 'Issue order');
    const foreign = await createWorkspace(owner, 'Independent issue order');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const otherScope = { ...scope, workspaceId: foreign.id };

    const create = async (workspaceScope: typeof scope, title: string) => {
      const [state] = await workspaceStates(workspaceScope);
      const result = await gql(
        'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id number position } }',
        {
          ...workspaceScope,
          variables: { input: { title, stateId: state.id, priority: 0 } },
        },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.createIssue as {
        id: string;
        number: number;
        position: string;
      };
    };
    const first = await create(scope, 'First');
    const second = await create(scope, 'Second');
    const third = await create(scope, 'Third');
    const external = await create(otherScope, 'Elsewhere');
    expect(first.position).toBe(external.position);

    const read = async (after?: string, first = 20) => {
      const result = await gql(
        `query ($first: Int!, $after: String) {
          issues(first: $first, after: $after, orderBy: { field: POSITION, direction: ASC }) {
            edges { node { id number position } }
            pageInfo { hasNextPage endCursor }
          }
        }`,
        { ...scope, variables: { first, after } },
      );
      expectNoGraphQLErrors(result);
      const { edges, pageInfo } = result.body.data.issues;
      return {
        nodes: edges.map(({ node }: { node: typeof second }) => node),
        pageInfo,
      };
    };
    expect((await read()).nodes).toEqual([third, second, first]);
    const move = (id: string, input: { beforeId?: string; afterId?: string }) =>
      gql(
        'mutation ($id: ID!, $input: MoveIssueInput!) { moveIssue(id: $id, input: $input) { id number position } }',
        { ...scope, variables: { id, input } },
      );
    const response = await move(first.id, { beforeId: third.id });
    expectNoGraphQLErrors(response);
    const moved = response.body.data.moveIssue;
    expect(moved.number).toBe(first.number);
    expect(moved.position).not.toBe(first.position);
    const repeated = await move(first.id, { beforeId: third.id });
    expectNoGraphQLErrors(repeated);
    expect(repeated.body.data.moveIssue).toEqual(moved);

    const firstPage = await read(undefined, 2);
    expect(firstPage.nodes).toEqual([moved, third]);
    expect(firstPage.pageInfo.hasNextPage).toBe(true);
    expect((await read(firstPage.pageInfo.endCursor, 2)).nodes).toEqual([
      second,
    ]);

    for (const input of [
      {},
      { beforeId: first.id },
      { afterId: external.id },
      { beforeId: third.id, afterId: second.id },
    ]) {
      const rejected = await move(first.id, input);
      expect(rejected.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    }
    const crossWorkspace = await move(external.id, { afterId: second.id });
    expect(crossWorkspace.body.errors[0].extensions.code).toBe('NOT_FOUND');

    const [fourth, movedAfter] = await Promise.all([
      create(scope, 'Fourth'),
      move(third.id, { afterId: second.id }),
    ]);
    expectNoGraphQLErrors(movedAfter);
    const final = await read();
    expect(final.nodes.map(({ id }: { id: string }) => id)).toEqual([
      fourth.id,
      first.id,
      second.id,
      third.id,
    ]);
    expect(
      new Set(final.nodes.map(({ position }: { position: string }) => position))
        .size,
    ).toBe(4);

    const archived = await gql(
      'mutation ($id: ID!) { archiveIssue(id: $id) { id } }',
      { ...scope, variables: { id: second.id } },
    );
    expectNoGraphQLErrors(archived);
    const invalidAnchor = await move(third.id, { beforeId: second.id });
    expect(invalidAnchor.body.errors[0].extensions.code).toBe('BAD_REQUEST');
    const archivedIssue = await move(second.id, { beforeId: first.id });
    expect(archivedIssue.body.errors[0].extensions.code).toBe('CONFLICT');
  });

  it('archives, restores, and clears expired issues within each workspace', async () => {
    const owner = await createAuthenticatedUser('Issue lifecycle owner');
    const member = await createAuthenticatedUser('Issue lifecycle member');
    const workspace = await createWorkspace(owner, 'Issue lifecycle');
    const foreign = await createWorkspace(owner, 'Other issue lifecycle');
    await addWorkspaceMember(owner, workspace.id, member.email);
    const options = { workspaceId: workspace.id, cookies: owner.cookies };
    const [{ id: stateId }] = await workspaceStates(options);
    const project = await gql(
      'mutation { createProject(input: { name: "Lifecycle" }) { id } }',
      options,
    );
    expectNoGraphQLErrors(project);
    const projectId = project.body.data.createProject.id as string;

    const createIssue = async (title: string) => {
      const result = await gql(
        'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
        {
          ...options,
          variables: {
            input: { stateId, projectId, title, priority: 0 },
          },
        },
      );
      expectNoGraphQLErrors(result);
      return result.body.data.createIssue.id as string;
    };

    const id = await createIssue('Archive and restore');
    const archive =
      'mutation ($id: ID!) { archiveIssue(id: $id) { archivedAt } }';
    const restore =
      'mutation ($id: ID!) { unarchiveIssue(id: $id) { id archivedAt trashedAt state { id } project { id } } }';
    const trash = 'mutation ($id: ID!) { deleteIssue(id: $id) }';
    const purge =
      'mutation ($id: ID!) { deleteIssue(id: $id, permanentlyDelete: true) }';
    const forIssue = { ...options, variables: { id } };

    for (const mutation of [archive, restore, trash]) {
      const denied = await gql(mutation, {
        ...forIssue,
        workspaceId: foreign.id,
      });
      expectGraphQLError(denied);
      expect(denied.body.errors[0].extensions.code).toBe('NOT_FOUND');
    }
    const archived = await gql(archive, forIssue);
    expectNoGraphQLErrors(archived);
    expect(archived.body.data.archiveIssue.archivedAt).toEqual(
      expect.any(String),
    );
    expect((await gql(archive, forIssue)).body.data.archiveIssue).toEqual(
      archived.body.data.archiveIssue,
    );

    const list = (
      variables: {
        includeArchived?: boolean;
        includeTrashed?: boolean;
        filter?: object;
        first?: number;
      } = {},
      scope = options,
    ) =>
      gql(
        'query ($includeArchived: Boolean! = false, $includeTrashed: Boolean! = false, $filter: IssueFilter, $first: Int = 30) { issues(includeArchived: $includeArchived, includeTrashed: $includeTrashed, filter: $filter, first: $first) { edges { node { id } } } issuesCount(includeArchived: $includeArchived, includeTrashed: $includeTrashed, filter: $filter) { count precision } }',
        { ...scope, variables },
      );
    const includeArchived = { includeArchived: true };
    const includeTrashed = { includeTrashed: true };
    const deletedFilter = { filter: { trashedAt: { $ne: null } } };
    const trashView = { ...includeTrashed, ...deletedFilter };
    const node = { node: { id } };
    expect((await list()).body.data.issues.edges).toEqual([]);
    expect((await list(includeArchived)).body.data.issues.edges).toEqual([
      node,
    ]);
    const outsideWorkspace = await list(includeArchived, {
      ...options,
      workspaceId: foreign.id,
    });
    expectNoGraphQLErrors(outsideWorkspace);
    expect(outsideWorkspace.body.data.issues.edges).toEqual([]);
    expect(outsideWorkspace.body.data.issuesCount).toEqual({
      count: 0,
      precision: 'EXACT',
    });
    const countOnly = await gql(
      'query ($filter: IssueFilter) { issuesCount(includeArchived: true, filter: $filter) { count precision } }',
      {
        ...options,
        variables: { filter: { archivedAt: { $ne: null } } },
      },
    );
    expectNoGraphQLErrors(countOnly);
    expect(countOnly.body.data.issuesCount).toEqual({
      count: 1,
      precision: 'EXACT',
    });
    expect(countOnly.body.extensions.cost).toMatchObject({
      requestedQueryCost: 11,
      actualQueryCost: 11,
    });
    const projectIssues = await gql(
      'query ($id: ID!) { project(id: $id) { issues(first: 30) { edges { node { id } } } } }',
      { ...options, variables: { id: projectId } },
    );
    expectNoGraphQLErrors(projectIssues);
    expect(projectIssues.body.data.project.issues.edges).toEqual([]);
    const archivedEdit = await gql(
      'mutation ($id: ID!) { updateIssue(id: $id, input: { title: "Changed" }) { id } }',
      forIssue,
    );
    expectGraphQLError(archivedEdit);
    expect(archivedEdit.body.errors[0].extensions.code).toBe('CONFLICT');
    const restored = await gql(restore, forIssue);
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.unarchiveIssue).toEqual({
      id,
      archivedAt: null,
      trashedAt: null,
      state: { id: stateId },
      project: { id: projectId },
    });
    expect((await list()).body.data.issues.edges).toEqual([node]);

    const memberOptions = { ...forIssue, cookies: member.cookies };
    const denied = await gql(purge, memberOptions);
    expectGraphQLError(denied);
    expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect((await gql(trash, memberOptions)).body.data.deleteIssue).toBe(id);
    expect((await list()).body.data.issues.edges).toEqual([]);
    expect((await list(includeArchived)).body.data.issues.edges).toEqual([]);
    expect((await list(trashView)).body.data.issues.edges).toEqual([node]);
    expectNoGraphQLErrors(await gql(restore, memberOptions));
    expectNoGraphQLErrors(await gql(archive, forIssue));
    expectNoGraphQLErrors(await gql(trash, forIssue));

    const activeId = await createIssue('Active only');
    const archivedId = await createIssue('Archived only');
    expectNoGraphQLErrors(
      await gql(archive, { ...options, variables: { id: archivedId } }),
    );
    for (const [visibility, ids] of [
      [{}, [activeId]],
      [includeArchived, [activeId, archivedId]],
      [includeTrashed, [activeId, id]],
      [{ ...includeArchived, ...includeTrashed }, [activeId, archivedId, id]],
      [deletedFilter, []],
      [trashView, [id]],
    ] as const) {
      const result = await list(visibility);
      expectNoGraphQLErrors(result);
      expect(result.body.data.issuesCount).toEqual({
        count: ids.length,
        precision: 'EXACT',
      });
      expect(
        result.body.data.issues.edges
          .map((edge: typeof node) => edge.node.id)
          .sort(),
      ).toEqual([...ids].sort());
    }
    const projectTrash = await gql(
      'query ($id: ID!, $filter: IssueFilter!) { project(id: $id) { issues(first: 1, includeTrashed: true, filter: $filter) { edges { node { id } } } } }',
      { ...options, variables: { id: projectId, ...deletedFilter } },
    );
    expectNoGraphQLErrors(projectTrash);
    expect(projectTrash.body.data.project.issues).toEqual({
      edges: [node],
    });

    const expiredId = await createIssue('Expired trash');
    await migrationOrm.em
      .getConnection()
      .execute(
        "update issue set trashed_at = now() - interval '31 days' where id = ?",
        [expiredId],
      );
    const expired = await gql(restore, {
      ...options,
      variables: { id: expiredId },
    });
    expectGraphQLError(expired);
    expect(expired.body.errors[0].extensions.code).toBe('CONFLICT');
    expect((await list(trashView)).body.data.issues.edges).toEqual([node]);

    await runRetentionSchedules(['IssueRetentionScheduler.purgeDeletedIssues']);
    const read = 'query ($id: ID!) { issue(id: $id) { id } }';
    expectGraphQLError(
      await gql(read, { ...options, variables: { id: expiredId } }),
    );
    expect((await list(trashView)).body.data.issues.edges).toEqual([node]);
    expect((await gql(purge, forIssue)).body.data.deleteIssue).toBe(id);
    expectGraphQLError(await gql(read, forIssue));
  }, 30_000);

  it('restores a deleted project or purges it after 30 days while preserving issues', async () => {
    const owner = await createAuthenticatedUser('Project trash owner');
    const workspace = await createWorkspace(owner, 'Project trash workspace');
    const foreign = await createWorkspace(owner, 'Other trash workspace');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const [{ id: stateId }] = await workspaceStates(scope);
    const project = await gql(
      'mutation { createProject(input: { name: "Trash project" }) { id } }',
      scope,
    );
    expectNoGraphQLErrors(project);
    const id = project.body.data.createProject.id as string;
    const issue = await gql(
      'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id } }',
      {
        ...scope,
        variables: {
          input: { stateId, projectId: id, title: 'Keep issue', priority: 0 },
        },
      },
    );
    expectNoGraphQLErrors(issue);
    const issueId = issue.body.data.createIssue.id as string;
    const options = { ...scope, variables: { id } };
    const trash = 'mutation ($id: ID!) { deleteProject(id: $id) }';
    const restore =
      'mutation ($id: ID!) { unarchiveProject(id: $id) { trashedAt issues(first: 1) { edges { node { id } } } } }';
    for (const operation of [trash, restore]) {
      const denied = await gql(operation, {
        ...options,
        workspaceId: foreign.id,
      });
      expect(denied.body.errors[0].extensions.code).toBe('NOT_FOUND');
    }
    expectNoGraphQLErrors(await gql(trash, options));
    const visibility =
      'query ($includeTrashed: Boolean!) { projects(first: 30, includeTrashed: $includeTrashed) { edges { node { id } } } projectsCount(includeTrashed: $includeTrashed) { count } }';
    for (const [includeTrashed, ids] of [
      [false, []],
      [true, [id]],
    ] as const) {
      const result = await gql(visibility, {
        ...scope,
        variables: { includeTrashed },
      });
      expectNoGraphQLErrors(result);
      expect(result.body.data).toEqual({
        projects: { edges: ids.map((item) => ({ node: { id: item } })) },
        projectsCount: { count: ids.length },
      });
    }
    const restored = await gql(restore, options);
    expectNoGraphQLErrors(restored);
    expect(restored.body.data.unarchiveProject).toEqual({
      trashedAt: null,
      issues: { edges: [{ node: { id: issueId } }] },
    });
    expectNoGraphQLErrors(await gql(trash, options));
    await migrationOrm.em.execute(
      "update project set trashed_at = now() - interval '31 days' where id = ?",
      [id],
    );
    const expired = await gql(restore, options);
    expect(expired.body.errors[0].extensions.code).toBe('CONFLICT');
    await runRetentionSchedules([
      'ProjectRetentionScheduler.purgeDeletedProjects',
    ]);
    const result = await gql(
      'query ($projectId: ID!, $issueId: ID!) { project(id: $projectId) { id } issue(id: $issueId) { title project { id } } }',
      { ...scope, variables: { projectId: id, issueId } },
    );
    expectNoGraphQLErrors(result);
    expect(result.body.data).toEqual({
      project: null,
      issue: { title: 'Keep issue', project: null },
    });
  });

  it('associates issues with projects in the current workspace', async () => {
    const owner = await createAuthenticatedUser('Project association owner');
    const workspace = await createWorkspace(owner, 'Project association');
    const foreign = await createWorkspace(owner, 'Other project association');
    const scope = { workspaceId: workspace.id, cookies: owner.cookies };
    const otherScope = { ...scope, workspaceId: foreign.id };
    const [{ id: stateId }, { id: nextStateId }] = await workspaceStates(scope);
    const createProject =
      'mutation { createProject(input: { name: "Release" }) { id } }';
    const project = await gql(createProject, scope);
    const otherProject = await gql(createProject, otherScope);
    expectNoGraphQLErrors(project);
    expectNoGraphQLErrors(otherProject);
    const projectId = project.body.data.createProject.id as string;
    const otherId = otherProject.body.data.createProject.id as string;
    const issueInput = { stateId, priority: 0, title: 'Release issue' };
    const createIssue = (id: string) =>
      gql(
        'mutation ($input: CreateIssueInput!) { createIssue(input: $input) { id project { id } } }',
        { ...scope, variables: { input: { ...issueInput, projectId: id } } },
      );
    expect((await createIssue(otherId)).body.errors[0].extensions.code).toBe(
      'BAD_REQUEST',
    );
    const created = await createIssue(projectId);
    expectNoGraphQLErrors(created);
    expect(created.body.data.createIssue.project).toEqual({ id: projectId });
    const issueId = created.body.data.createIssue.id as string;
    await expect(
      migrationOrm.em.execute('update issue set project_id = ? where id = ?', [
        otherId,
        issueId,
      ]),
    ).rejects.toThrow('issue_workspace_project_foreign');
    const setProject = (id: string | null) =>
      gql(
        'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { project { id } } }',
        { ...scope, variables: { id: issueId, input: { projectId: id } } },
      );
    expect((await setProject(otherId)).body.errors[0].extensions.code).toBe(
      'BAD_REQUEST',
    );
    const detail =
      'query ($id: ID!) { project(id: $id) { issues(first: 10) { edges { node { id } } } } }';
    const read = await gql(detail, { ...scope, variables: { id: projectId } });
    expectNoGraphQLErrors(read);
    expect(read.body.data.project.issues.edges).toEqual([
      { node: { id: issueId } },
    ]);
    const hidden = await gql(detail, {
      ...otherScope,
      variables: { id: projectId },
    });
    expectNoGraphQLErrors(hidden);
    expect(hidden.body.data.project).toBeNull();
    const removed = await setProject(null);
    expectNoGraphQLErrors(removed);
    expect(removed.body.data.updateIssue.project).toBeNull();
    expect(
      (await gql(detail, { ...scope, variables: { id: projectId } })).body.data
        .project.issues.edges,
    ).toEqual([]);
    const reassigned = await gql(
      'mutation ($id: ID!, $input: UpdateIssueInput!) { updateIssue(id: $id, input: $input) { project { id } state { id } } }',
      {
        ...scope,
        variables: { id: issueId, input: { projectId, stateId: nextStateId } },
      },
    );
    expectNoGraphQLErrors(reassigned);
    expect(reassigned.body.data.updateIssue).toEqual({
      project: { id: projectId },
      state: { id: nextStateId },
    });
  });

  it.each([false, true])(
    'cascades workspace-key deletion and rejects reuse after workspace deletion (following mutation: %s)',
    async (followingMutation) => {
      const owner = await createAuthenticatedUser('Deleting key owner');
      const workspace = await createWorkspace(owner, 'Key deletion cascade');
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Deletion key',
        permissions: ['WORKSPACE__DELETE'],
      });
      const connection = migrationOrm.em.getConnection();
      const readKey = () =>
        connection.execute<{ id: string }[]>(
          'select id from api_key where id = ?',
          [key.entity.id],
        );
      expect(await readKey()).toEqual([{ id: key.entity.id }]);
      const response = await gql(
        `mutation($id: ID!) { deleteWorkspace(id: $id) { id } ${followingMutation ? 'stopImpersonating { id }' : ''} }`,
        {
          bearerToken: key.apiKey,
          workspaceId: workspace.id,
          variables: { id: workspace.id },
        },
      );
      if (followingMutation) {
        expectGraphQLError(response);
        expect(response.body.errors[0].path).toEqual(['stopImpersonating']);
        expect(response.body.errors[0].extensions.code).toBe('UNAUTHORIZED');
      } else {
        expectNoGraphQLErrors(response);
      }
      expect(await readKey()).toEqual([]);
      const rejected = await gql('query { selectedWorkspace { id } }', {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
      });
      expect(rejected.status).toBe(401);
      expect(rejected.body.message).toBe('Invalid API key');
      expect(await readKey()).toEqual([]);
    },
  );

  it('clears the parent workspace scope after deletion before the next mutation', async () => {
    const owner = await createAuthenticatedUser('Deleting owner');
    const user = await createAuthenticatedUser('Retained member');
    const workspace = await createWorkspace(owner, 'Deleted workspace');
    const member = await addWorkspaceMember(owner, workspace.id, user.email);
    const response = await gql(
      'mutation ($id: ID!, $memberId: ID!) { deleteWorkspace(id: $id) { id } removeWorkspaceMember(id: $memberId) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: workspace.id, memberId: member.id },
      },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['removeWorkspaceMember']);
    expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(
      await migrationOrm.em.execute(
        'select id from workspace_member where id = ?',
        [member.id],
      ),
    ).toEqual([]);
    expect(
      await migrationOrm.em.execute('select id from workspace where id = ?', [
        workspace.id,
      ]),
    ).toEqual([]);
  });

  it('invalidates workspace authorization between serial mutation fields after leaving', async () => {
    const owner = await createAuthenticatedUser('Departing owner');
    const workspace = await createWorkspace(owner, 'Retained workspace');
    const response = await gql(
      'mutation ($id: ID!) { leaveWorkspace { memberId } deleteWorkspace(id: $id) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: workspace.id },
      },
    );
    expectGraphQLError(response);
    expect(response.body.errors[0].path).toEqual(['deleteWorkspace']);
    expect(
      await migrationOrm.em.execute(
        'select id from workspace_member where workspace_id = ? and user_id = ?',
        [workspace.id, owner.user.id],
      ),
    ).toEqual([]);
    expect(
      await migrationOrm.em.execute('select id from workspace where id = ?', [
        workspace.id,
      ]),
    ).toEqual([{ id: workspace.id }]);
    const current = await gql(
      'query { currentUser { id } currentWorkspaceMember { id } selectedWorkspace { id } }',
      { cookies: owner.cookies },
    );
    expectNoGraphQLErrors(current);
    expect(current.body.data).toEqual({
      currentUser: { id: owner.user.id },
      currentWorkspaceMember: null,
      selectedWorkspace: null,
    });
  });

  it('returns ID-only invitation results without requiring access to the inviter profile', async () => {
    const owner = await createAuthenticatedUser(
      'WorkspaceInvitation payload owner',
    );
    const recipient = await createAuthenticatedUser(
      'WorkspaceInvitation recipient',
    );
    const administrator = await createAuthenticatedUser(
      'WorkspaceInvitation administrator',
    );
    const workspace = await createWorkspace(
      owner,
      'WorkspaceInvitation payloads',
    );
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      administrator.email,
    );
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);
    for (const action of ['reject', 'cancel'] as const) {
      const invitation = await createWorkspaceInvitation(owner, workspace.id, {
        email: recipient.email,
        roles: ['MEMBER'],
      });
      const response = await gql(
        `mutation ($id: ID!) { ${action}WorkspaceInvitation(id: $id) { __typename id } }`,
        {
          cookies:
            action === 'reject' ? recipient.cookies : administrator.cookies,
          ...(action === 'cancel' ? { workspaceId: workspace.id } : {}),
          variables: { id: invitation.id },
        },
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data[`${action}WorkspaceInvitation`]).toEqual({
        __typename:
          action === 'reject'
            ? 'RejectWorkspaceInvitationPayload'
            : 'CancelWorkspaceInvitationPayload',
        id: invitation.id,
      });
      expect(
        await migrationOrm.em.execute(
          'select status from workspace_invitation where id = ?',
          [invitation.id],
        ),
      ).toEqual([{ status: action === 'reject' ? 'rejected' : 'canceled' }]);
    }
  });

  it('allows multiple owners through role updates without an ownership-transfer endpoint', async () => {
    const owner = await createAuthenticatedUser('Role Owner');
    const secondOwner = await createAuthenticatedUser('Second Owner');
    const workspace = await createWorkspace(owner, 'Multiple Owners');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      secondOwner.email,
    );
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['OWNER']);
    const connection = migrationOrm.em.getConnection();
    const owners = await connection.execute<{ id: string; user_id: string }[]>(
      `select id, user_id from workspace_member where workspace_id = ? and 'owner' = any(roles)`,
      [workspace.id],
    );
    expect(owners.map(({ user_id }) => user_id).sort()).toEqual(
      [owner.user.id, secondOwner.user.id].sort(),
    );
    const original = owners.find(({ user_id }) => user_id === owner.user.id);
    assert.ok(original, 'Expected the original workspace owner');
    await setWorkspaceMemberRoles(secondOwner, workspace.id, original.id, [
      'ADMIN',
    ]);

    const denied = await gql(
      'mutation ($id: ID!, $input: SetWorkspaceMemberRolesInput!) { setWorkspaceMemberRoles(id: $id, input: $input) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: original.id, input: { roles: ['OWNER'] } },
      },
    );
    expectGraphQLError(denied);
    expect(denied.body.errors[0].message).toContain(
      'Workspace permissions exceed issuer permissions',
    );
    const remainingOwners = await connection.execute<{ user_id: string }[]>(
      `select user_id from workspace_member where workspace_id = ? and 'owner' = any(roles)`,
      [workspace.id],
    );
    expect(remainingOwners).toEqual([{ user_id: secondOwner.user.id }]);
  });

  it.each(['disable', 'remove', 'leave'] as const)(
    'allows %s of an owner without deleting the workspace',
    async (action) => {
      const owner = await createAuthenticatedUser('Lifecycle Owner');
      const admin = await createAuthenticatedUser('Lifecycle Admin');
      const workspace = await createWorkspace(owner, 'Owner lifecycle');
      const adminWorkspaceMember = await addWorkspaceMember(
        owner,
        workspace.id,
        admin.email,
      );
      await setWorkspaceMemberRoles(
        owner,
        workspace.id,
        adminWorkspaceMember.id,
        ['ADMIN'],
      );
      const current = await gql('query { currentWorkspaceMember { id } }', {
        cookies: owner.cookies,
        workspaceId: workspace.id,
      });
      expectNoGraphQLErrors(current);
      const id = current.body.data.currentWorkspaceMember.id as string;
      const query =
        action === 'disable'
          ? 'mutation($id: ID!) { updateWorkspaceMember(id: $id, input: { status: DISABLED }) { id } }'
          : action === 'remove'
            ? 'mutation($id: ID!) { removeWorkspaceMember(id: $id) { id } }'
            : 'mutation { leaveWorkspace { memberId } }';
      if (action !== 'leave') {
        const ordinary = await createAuthenticatedUser(
          'Unprivileged WorkspaceMember',
        );
        await addWorkspaceMember(owner, workspace.id, ordinary.email);
        expectGraphQLError(
          await gql(query, {
            cookies: ordinary.cookies,
            workspaceId: workspace.id,
            variables: { id },
          }),
        );
      }
      const result = await gql(query, {
        cookies: action === 'leave' ? owner.cookies : admin.cookies,
        workspaceId: workspace.id,
        variables: { id },
      });
      expectNoGraphQLErrors(result);
      const rows = await migrationOrm.em
        .getConnection()
        .execute<
          { status: string }[]
        >('select status from workspace_member where id = ?', [id]);
      expect(rows).toEqual(
        action === 'disable' ? [{ status: 'DISABLED' }] : [],
      );
      const [retained] = await migrationOrm.em
        .getConnection()
        .execute<
          { id: string }[]
        >('select id from workspace where id = ?', [workspace.id]);
      expect(retained.id).toBe(workspace.id);
    },
  );

  it.each(['member', 'invitation', 'acceptance'] as const)(
    'blocks %s after a concurrent workspace deletion',
    async (kind) => {
      const owner = await createAuthenticatedUser('Deletion Race Owner');
      const invitee = await createAuthenticatedUser('Deletion Race Invitee');
      const workspace = await createWorkspace(owner, 'Deletion Race');
      const invitation =
        kind === 'acceptance'
          ? await createWorkspaceInvitation(owner, workspace.id, {
              email: invitee.email,
              roles: ['MEMBER'],
            })
          : null;
      const createOperations = {
        member: () =>
          gql(
            `mutation ($input: AddWorkspaceMemberInput!) { addWorkspaceMember(input: $input) { id } }`,
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: { input: { email: invitee.email } },
            },
          ),
        invitation: () =>
          gql(
            `mutation ($input: CreateWorkspaceInvitationInput!) { createWorkspaceInvitation(input: $input) { id } }`,
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: {
                input: { email: invitee.email, roles: ['MEMBER'] },
              },
            },
          ),
        acceptance: () =>
          gql(
            `mutation ($invitationId: ID!) { acceptWorkspaceInvitation(id: $invitationId) { id } }`,
            {
              cookies: invitee.cookies,
              variables: { invitationId: invitation?.id },
            },
          ),
      };
      const responses = await raceWithWorkspaceLock(workspace.id, [
        () =>
          gql(
            'mutation ($workspaceId: ID!) { deleteWorkspace(id: $workspaceId) { id } }',
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
            },
          ),
        createOperations[kind],
      ]);
      expectNoGraphQLErrors(responses[0]);
      expect(responses[1].body.errors).toEqual([
        expect.objectContaining({
          message: 'Workspace not found',
        }),
      ]);
      const connection = migrationOrm.em.getConnection();
      expect(
        await connection.execute(
          'select user_id from workspace_member where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([]);
      expect(
        await connection.execute(
          'select status from workspace_invitation where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([]);
    },
    20_000,
  );

  it('rechecks invitee identity after waiting for the workspace lock', async () => {
    const owner = await createAuthenticatedUser('Invite Race Owner');
    const workspace = await createWorkspace(owner, 'Invite Identity Race');
    const email = uniqueEmail('late-registration');
    const connection = migrationOrm.em.getConnection();
    let pending: Promise<request.Response> | undefined;
    try {
      await connection.transactional(async (transaction) => {
        await connection.execute(
          'select id from workspace where id = ? for update',
          [workspace.id],
          'all',
          transaction,
        );
        pending = Promise.resolve(
          gql(
            'mutation ($input: CreateWorkspaceInvitationInput!) { createWorkspaceInvitation(input: $input) { id } }',
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: { input: { email, roles: ['MEMBER'] } },
            },
          ),
        );
        await vi.waitFor(
          async () => {
            const [waiting] = await connection.execute<{ count: number }[]>(
              `select count(*)::int as count from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%"workspace"%'`,
            );
            expect(waiting.count).toBe(1);
          },
          { timeout: 5000, interval: 20 },
        );
        const user = await createAuthenticatedUser(
          'Late Registered WorkspaceMember',
          email,
        );
        await connection.execute(
          'insert into workspace_member (id, user_id, workspace_id, name) values (?, ?, ?, ?)',
          [uuidv7(), user.user.id, workspace.id, 'Late WorkspaceMember'],
          'run',
          transaction,
        );
      });
      const response = await pending;
      assert.ok(response, 'Expected the invitation response');
      expect(response.body.errors).toEqual([
        expect.objectContaining({ message: 'User is already a member' }),
      ]);
      expect(
        await connection.execute(
          'select id from workspace_invitation where workspace_id = ?',
          [workspace.id],
        ),
      ).toEqual([]);
    } finally {
      await pending;
    }
  }, 20_000);

  it.each(['add', 'accept'] as const)(
    'keeps invitations terminal when %s wins a concurrent membership creation',
    async (first) => {
      const owner = await createAuthenticatedUser(
        'WorkspaceMembership Race Owner',
      );
      const invitee = await createAuthenticatedUser(
        'WorkspaceMembership Race Invitee',
      );
      const workspace = await createWorkspace(
        owner,
        'WorkspaceMembership Race',
      );
      const invitation = await createWorkspaceInvitation(owner, workspace.id, {
        email: invitee.email,
        roles: ['MEMBER'],
      });
      const operations = {
        add: () =>
          gql(
            `mutation ($input: AddWorkspaceMemberInput!) { addWorkspaceMember(input: $input) { id } }`,
            {
              cookies: owner.cookies,
              workspaceId: workspace.id,
              variables: { input: { email: invitee.email } },
            },
          ),
        accept: () =>
          gql(
            `mutation ($invitationId: ID!) { acceptWorkspaceInvitation(id: $invitationId) { id } }`,
            {
              cookies: invitee.cookies,
              variables: { invitationId: invitation.id },
            },
          ),
      };
      const responses = await raceWithWorkspaceLock(workspace.id, [
        operations[first],
        operations[first === 'add' ? 'accept' : 'add'],
      ]);
      expectNoGraphQLErrors(responses[0]);
      expect(responses[1].body.errors).toEqual([
        expect.objectContaining({
          message:
            first === 'add'
              ? 'Workspace invitation is not pending'
              : 'User is already a member',
        }),
      ]);
      const connection = migrationOrm.em.getConnection();
      expect(
        await connection.execute(
          'select user_id from workspace_member where workspace_id = ? and user_id = ?',
          [workspace.id, invitee.user.id],
        ),
      ).toEqual([{ user_id: invitee.user.id }]);
      expect(
        await connection.execute(
          'select status from workspace_invitation where id = ?',
          [invitation.id],
        ),
      ).toEqual([{ status: first === 'add' ? 'canceled' : 'accepted' }]);
      const pending = await gql(
        'query { currentUser { invitations(first: 20) { edges { node { id } } } } }',
        { cookies: invitee.cookies },
      );
      expectNoGraphQLErrors(pending);
      expect(pending.body.data.currentUser.invitations.edges).toEqual([]);
    },
    20_000,
  );

  it('returns forbidden when leaving without a current member', async () => {
    const user = await createAuthenticatedUser('Non WorkspaceMember');
    const owner = await createAuthenticatedUser('Other Owner');
    const workspace = await createWorkspace(owner, 'Other Workspace');
    for (const workspaceId of [undefined, workspace.id]) {
      const response = await gql('mutation { leaveWorkspace { memberId } }', {
        cookies: user.cookies,
        workspaceId,
      });
      expect(response.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        }),
      ]);
    }
  });

  it('resolves workspace context from header and cookie while returning null for missing member context', async () => {
    const alice = await createAuthenticatedUser('Alice');
    const bob = await createAuthenticatedUser('Bob');
    const aliceWorkspace = await createWorkspace(alice, 'Alice Workspace');
    const bobWorkspace = await createWorkspace(bob, 'Bob Workspace');

    const fromHeader = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            id
            roles
            user {
              email
            }
          }
        }
      `,
      { cookies: alice.cookies, workspaceId: aliceWorkspace.id },
    );

    expectNoGraphQLErrors(fromHeader);
    expect(fromHeader.body.data.selectedWorkspace).toEqual(aliceWorkspace);
    expect(fromHeader.body.data.currentWorkspaceMember).toMatchObject({
      roles: ['OWNER'],
      user: {
        email: alice.email,
      },
    });

    const fromCookie = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            roles
          }
        }
      `,
      {
        cookies: [...alice.cookies, `workspace=${aliceWorkspace.id}`],
      },
    );

    expectNoGraphQLErrors(fromCookie);
    expect(fromCookie.body.data.selectedWorkspace).toEqual(aliceWorkspace);
    expect(fromCookie.body.data.currentWorkspaceMember.roles).toEqual([
      'OWNER',
    ]);

    const crossWorkspace = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            id
          }
          currentSession {
            id
          }
        }
      `,
      { cookies: alice.cookies, workspaceId: bobWorkspace.id },
    );

    expectNoGraphQLErrors(crossWorkspace);
    expect(crossWorkspace.body.data.selectedWorkspace).toEqual(bobWorkspace);
    expect(crossWorkspace.body.data.currentWorkspaceMember).toBeNull();
    expect(crossWorkspace.body.data.currentSession.id).toEqual(
      expect.any(String),
    );

    const withoutWorkspace = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
          currentWorkspaceMember {
            id
          }
        }
      `,
      { cookies: alice.cookies },
    );

    expectNoGraphQLErrors(withoutWorkspace);
    expect(withoutWorkspace.body.data.selectedWorkspace).toBeNull();
    expect(withoutWorkspace.body.data.currentWorkspaceMember).toBeNull();

    const aliceWorkspaces = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            workspaces(first: 10) {
              edges {
                node {
                  id
                  name
                }
              }
            }
          }
        }
      `,
      { cookies: alice.cookies, workspaceId: aliceWorkspace.id },
    );

    expectNoGraphQLErrors(aliceWorkspaces);
    expect(aliceWorkspaces.body.data.currentUser.workspaces).toMatchObject({
      edges: [
        {
          node: aliceWorkspace,
        },
      ],
    });
  });

  it('lists all workspaces for the current user even when a workspace is active', async () => {
    const user = await createAuthenticatedUser('Workspace Switcher User');
    const firstWorkspace = await createWorkspace(
      user,
      'First Switcher Workspace',
    );
    const secondWorkspace = await createWorkspace(
      user,
      'Second Switcher Workspace',
    );

    const response = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            workspaces(first: 10) {
              edges {
                node {
                  id
                  name
                }
              }
            }
          }
        }
      `,
      { cookies: user.cookies, workspaceId: firstWorkspace.id },
    );

    expectNoGraphQLErrors(response);
    expect(response.body.data.currentUser.workspaces.edges).toHaveLength(2);
    expect(response.body.data.currentUser.workspaces.edges).toEqual(
      expect.arrayContaining([
        {
          node: firstWorkspace,
        },
        {
          node: secondWorkspace,
        },
      ]),
    );
  });

  it('updates and permanently deletes workspaces while enforcing member role rules', async () => {
    const owner = await createAuthenticatedUser('Workspace Owner');
    const memberUser = await createAuthenticatedUser(
      'Workspace WorkspaceMember',
    );
    const workspace = await createWorkspace(owner, 'Lifecycle Workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      memberUser.email,
    );

    const rejectedWorkspaceMemberUpdate = await gql(
      /* GraphQL */ `
        mutation UpdateWorkspace(
          $workspaceId: ID!
          $input: UpdateWorkspaceInput!
        ) {
          updateWorkspace(id: $workspaceId, input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            name: 'Rejected Workspace Name',
          },
        },
      },
    );

    expectGraphQLError(rejectedWorkspaceMemberUpdate);

    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);

    const updatedByAdmin = await gql(
      /* GraphQL */ `
        mutation UpdateWorkspace(
          $workspaceId: ID!
          $input: UpdateWorkspaceInput!
        ) {
          updateWorkspace(id: $workspaceId, input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            name: 'Renamed Lifecycle Workspace',
          },
        },
      },
    );

    expectNoGraphQLErrors(updatedByAdmin);
    expect(updatedByAdmin.body.data.updateWorkspace).toEqual({
      id: workspace.id,
    });
    expect(
      await migrationOrm.em.execute('select name from workspace where id = ?', [
        workspace.id,
      ]),
    ).toEqual([{ name: 'Renamed Lifecycle Workspace' }]);

    const rejectedAdminDelete = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          deleteWorkspace(id: $workspaceId) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );

    expectGraphQLError(rejectedAdminDelete);

    const deleted = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          deleteWorkspace(id: $workspaceId) {
            id
            __typename
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(deleted);
    expect(deleted.body.data.deleteWorkspace).toMatchObject({
      id: workspace.id,
      __typename: 'DeleteWorkspacePayload',
    });

    const deletedLookup = await gql(
      /* GraphQL */ `
        query Workspace($id: ID!) {
          workspace(id: $id) {
            id
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: workspace.id,
        },
      },
    );

    expectNoGraphQLErrors(deletedLookup);
    expect(deletedLookup.body.data.workspace).toBeNull();
  });

  it('paginates invitation fields without escaping their parent authorization scope', async () => {
    const owner = await createAuthenticatedUser(
      'WorkspaceInvitation Page Owner',
    );
    const recipient = await createAuthenticatedUser(
      'WorkspaceInvitation Page Recipient',
    );
    const workspaces = await Promise.all([
      createWorkspace(owner, 'WorkspaceInvitation Page A'),
      createWorkspace(owner, 'WorkspaceInvitation Page B'),
    ]);
    const invitations = [];
    for (const workspace of workspaces) {
      invitations.push(
        await createWorkspaceInvitation(owner, workspace.id, {
          email: recipient.email,
          roles: ['MEMBER'],
        }),
      );
    }
    const unrelated = await createWorkspaceInvitation(owner, workspaces[0].id, {
      email: 'other-invitation-recipient@example.com',
      roles: ['MEMBER'],
    });
    const userQuery = `query($after: String, $before: String, $first: Int, $last: Int, $filter: WorkspaceInvitationFilter) {
      currentUser { invitations(first: $first, last: $last, after: $after, before: $before, filter: $filter) {
        edges { node { id } }
        pageInfo { startCursor endCursor hasNextPage hasPreviousPage }
      } }
    }`;
    const first = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 1 },
    });
    expectNoGraphQLErrors(first);
    const firstPage = first.body.data.currentUser.invitations;
    expect(firstPage.edges).toHaveLength(1);
    expect(firstPage.pageInfo.hasNextPage).toBe(true);
    const second = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 1, after: firstPage.pageInfo.endCursor },
    });
    expectNoGraphQLErrors(second);
    const secondPage = second.body.data.currentUser.invitations;
    expect(secondPage.pageInfo.hasNextPage).toBe(false);
    expect(
      [...firstPage.edges, ...secondPage.edges]
        .map(({ node }: { node: { id: string } }) => node.id)
        .sort(),
    ).toEqual(invitations.map(({ id }) => id).sort());
    const previous = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { last: 1, before: secondPage.pageInfo.startCursor },
    });
    expectNoGraphQLErrors(previous);
    expect(previous.body.data.currentUser.invitations.edges).toEqual(
      firstPage.edges,
    );
    const override = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 20, filter: { email: { $eq: unrelated.email } } },
    });
    expectNoGraphQLErrors(override);
    expect(override.body.data.currentUser.invitations.edges).toHaveLength(0);

    const scoped = await gql(
      `query($filter: WorkspaceInvitationFilter) {
      selectedWorkspace { invitations(first: 1, filter: $filter) { edges { node { id } } pageInfo { hasNextPage } } }
    }`,
      {
        cookies: owner.cookies,
        workspaceId: workspaces[0].id,
        variables: { filter: { status: { $eq: 'pending' } } },
      },
    );
    expectNoGraphQLErrors(scoped);
    expect(scoped.body.data.selectedWorkspace.invitations.edges).toHaveLength(
      1,
    );
    expect(
      scoped.body.data.selectedWorkspace.invitations.pageInfo.hasNextPage,
    ).toBe(true);

    for (const field of ['invitations', 'members']) {
      const wrongWorkspace = await gql(
        `query($id: ID!) { workspace(id: $id) { ${field}(first: 1) { edges { node { id } } } } }`,
        {
          cookies: owner.cookies,
          workspaceId: workspaces[0].id,
          variables: { id: workspaces[1].id },
        },
      );
      expect(wrongWorkspace.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }
    await migrationOrm.em
      .getConnection()
      .execute(`update "user" set roles = array['admin'] where id = ?`, [
        owner.user.id,
      ]);
    for (const field of ['invitations', 'workspaces', 'apiKeys']) {
      const wrongUser = await gql(
        `query($id: ID!) { user(id: $id) { ${field}(first: 1) { edges { node { id } } } } }`,
        {
          cookies: owner.cookies,
          variables: { id: recipient.user.id },
        },
      );
      expect(wrongUser.body.errors?.[0].extensions.code).toBe('FORBIDDEN');
    }
    await migrationOrm.em
      .getConnection()
      .execute(
        "update workspace_invitation set expires_at = now() - interval '1 day' where id = ?",
        [invitations[0].id],
      );
    const unexpired = await gql(userQuery, {
      cookies: recipient.cookies,
      variables: { first: 20 },
    });
    expectNoGraphQLErrors(unexpired);
    expect(unexpired.body.data.currentUser.invitations.edges).toEqual([
      { node: { id: invitations[1].id } },
    ]);
  });

  it('manages members, invite acceptance, and member removal through real auth', async () => {
    const owner = await createAuthenticatedUser('WorkspaceMember Owner');
    const memberUser = await createAuthenticatedUser('WorkspaceMember Target');
    const invitee = await createAuthenticatedUser('Invite Target');
    const wrongInvitee = await createAuthenticatedUser('Wrong Invite Target');
    const workspace = await createWorkspace(owner, 'WorkspaceMember Workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      memberUser.email,
    );

    const roleCatalog = await gql(
      /* GraphQL */ `
        query WorkspaceRoleCatalog {
          workspaceRoles {
            role
            grantable
          }
          workspacePermissions {
            permission
            grantable
          }
        }
      `,
      { cookies: owner.cookies, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(roleCatalog);
    expect(roleCatalog.body.data.workspaceRoles).toEqual(
      expect.arrayContaining(
        ['OWNER', 'ADMIN', 'MEMBER'].map((role) => ({
          role,
          grantable: true,
        })),
      ),
    );
    expect(roleCatalog.body.data.workspacePermissions).toContainEqual({
      permission: 'WORKSPACE_MEMBER__SET_PERMISSIONS',
      grantable: true,
    });

    const currentWorkspaceMember = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            id
            name
            email
            roles
            status
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(currentWorkspaceMember);
    expect(
      currentWorkspaceMember.body.data.currentWorkspaceMember,
    ).toMatchObject({
      id: member.id,
      roles: ['MEMBER'],
      status: 'ACTIVE',
      name: memberUser.user.name,
      email: memberUser.email,
    });

    const deniedWithoutAbility = await gql(
      'mutation ($id: ID!, $input: SetWorkspaceMemberPermissionsInput!) { setWorkspaceMemberPermissions(id: $id, input: $input) { id } }',
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: { id: member.id, input: { permissions: [] } },
      },
    );
    expectGraphQLError(deniedWithoutAbility);

    const updatedWorkspaceMember = await setWorkspaceMemberPermissions(
      owner,
      workspace.id,
      member.id,
      ['WORKSPACE__UPDATE', 'WORKSPACE_MEMBER__SET_PERMISSIONS'],
    );

    expect(updatedWorkspaceMember.permissions).toEqual([
      'WORKSPACE__UPDATE',
      'WORKSPACE_MEMBER__SET_PERMISSIONS',
    ]);

    const memberPermissions = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            permissions
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(memberPermissions);
    expect(memberPermissions.body.data.currentWorkspaceMember).toEqual({
      permissions: ['WORKSPACE__UPDATE', 'WORKSPACE_MEMBER__SET_PERMISSIONS'],
    });

    // A member's explicit permission-setting ability, not the owner role, permits grants.
    expect(
      await setWorkspaceMemberPermissions(memberUser, workspace.id, member.id, [
        'WORKSPACE__UPDATE',
        'WORKSPACE_MEMBER__SET_PERMISSIONS',
      ]),
    ).toMatchObject({
      permissions: ['WORKSPACE__UPDATE', 'WORKSPACE_MEMBER__SET_PERMISSIONS'],
    });

    const rejectedPermissionEscalation = await gql(
      /* GraphQL */ `
        mutation SetWorkspaceMemberPermissions(
          $id: ID!
          $input: SetWorkspaceMemberPermissionsInput!
        ) {
          setWorkspaceMemberPermissions(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        variables: {
          id: member.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        },
        workspaceId: workspace.id,
      },
    );

    expectGraphQLError(rejectedPermissionEscalation);
    expect(rejectedPermissionEscalation.body.errors[0].message).toContain(
      'Workspace permissions exceed issuer permissions',
    );

    const rejectedWorkspaceMemberAdd = await gql(
      /* GraphQL */ `
        mutation AddWorkspaceMember($input: AddWorkspaceMemberInput!) {
          addWorkspaceMember(input: $input) {
            id
          }
        }
      `,
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            email: invitee.email,
          },
        },
      },
    );

    expectGraphQLError(rejectedWorkspaceMemberAdd);

    const invite = await createWorkspaceInvitation(owner, workspace.id, {
      email: invitee.email,
      roles: ['MEMBER'],
    });

    const invitationById = await gql(
      /* GraphQL */ `
        query WorkspaceInvitation($id: ID!) {
          workspaceInvitation(id: $id) {
            id
            email
            roles
            status
            expiresAt
            workspace {
              id
              name
            }
          }
        }
      `,
      {
        cookies: invitee.cookies,
        variables: {
          id: invite.id,
        },
      },
    );

    expectNoGraphQLErrors(invitationById);
    const privateInviter = await gql(
      'query($id: ID!) { workspaceInvitation(id: $id) { inviter { name email } } }',
      { cookies: invitee.cookies, variables: { id: invite.id } },
    );
    expectGraphQLError(privateInviter);
    expect(privateInviter.body.data?.workspaceInvitation ?? null).toBeNull();
    const hiddenWorkspaceInvitation = await gql(
      'query($id: ID!) { workspaceInvitation(id: $id) { id } }',
      {
        cookies: wrongInvitee.cookies,
        workspaceId: workspace.id,
        variables: { id: invite.id },
      },
    );
    expectNoGraphQLErrors(hiddenWorkspaceInvitation);
    expect(hiddenWorkspaceInvitation.body.data.workspaceInvitation).toBeNull();
    expect(invitationById.body.data.workspaceInvitation).toMatchObject({
      id: invite.id,
      email: invitee.email,
      roles: ['MEMBER'],
      status: 'PENDING',
      workspace,
    });

    const rejectedWrongEmail = await gql(
      /* GraphQL */ `
        mutation AcceptWorkspaceInvitation($invitationId: ID!) {
          acceptWorkspaceInvitation(id: $invitationId) {
            id
          }
        }
      `,
      {
        cookies: wrongInvitee.cookies,
        variables: {
          invitationId: invite.id,
        },
      },
    );

    expectGraphQLError(rejectedWrongEmail);

    const invalidAcceptance = await gql(
      'mutation($id: ID!) { acceptWorkspaceInvitation(id: $id) { invitation { inviter { id } } } }',
      { cookies: invitee.cookies, variables: { id: invite.id } },
    );
    expect(invalidAcceptance.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining(
            'Cannot query field "invitation" on type "AcceptWorkspaceInvitationPayload"',
          ),
        }),
      ]),
    );
    expect(
      await migrationOrm.em
        .getConnection()
        .execute('select status from workspace_invitation where id = ?', [
          invite.id,
        ]),
    ).toEqual([{ status: 'pending' }]);
    expect(
      await migrationOrm.em
        .getConnection()
        .execute(
          'select id from workspace_member where workspace_id = ? and user_id = ?',
          [workspace.id, invitee.user.id],
        ),
    ).toEqual([]);

    const accepted = await gql(
      /* GraphQL */ `
        mutation AcceptWorkspaceInvitation($invitationId: ID!) {
          acceptWorkspaceInvitation(id: $invitationId) {
            id
            memberId
            workspaceId
          }
        }
      `,
      {
        cookies: invitee.cookies,
        variables: {
          invitationId: invite.id,
        },
      },
    );

    expectNoGraphQLErrors(accepted);
    expect(accepted.body.data.acceptWorkspaceInvitation).toEqual({
      id: invite.id,
      memberId: expect.any(String),
      workspaceId: workspace.id,
    });
    const acceptedWorkspaceMemberId =
      accepted.body.data.acceptWorkspaceInvitation.memberId;
    expect(
      await migrationOrm.em
        .getConnection()
        .execute('select status from workspace_invitation where id = ?', [
          invite.id,
        ]),
    ).toEqual([{ status: 'accepted' }]);
    expect(
      await migrationOrm.em
        .getConnection()
        .execute(
          'select roles, status, user_id from workspace_member where id = ?',
          [acceptedWorkspaceMemberId],
        ),
    ).toEqual([
      { roles: ['member'], status: 'ACTIVE', user_id: invitee.user.id },
    ]);

    const removed = await gql(
      /* GraphQL */ `
        mutation RemoveWorkspaceMember($id: ID!) {
          removeWorkspaceMember(id: $id) {
            __typename
            id
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: acceptedWorkspaceMemberId,
        },
      },
    );

    expectNoGraphQLErrors(removed);
    expect(removed.body.data.removeWorkspaceMember).toEqual({
      __typename: 'RemoveWorkspaceMemberPayload',
      id: acceptedWorkspaceMemberId,
    });

    const rejectedRemovedWorkspaceMember = await gql(
      /* GraphQL */ `
        query {
          currentWorkspaceMember {
            id
          }
        }
      `,
      {
        cookies: invitee.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(rejectedRemovedWorkspaceMember);
    expect(
      rejectedRemovedWorkspaceMember.body.data.currentWorkspaceMember,
    ).toBeNull();

    const left = await gql(
      'mutation { leaveWorkspace { __typename memberId } }',
      {
        cookies: memberUser.cookies,
        workspaceId: workspace.id,
      },
    );
    expectNoGraphQLErrors(left);
    expect(left.body.data.leaveWorkspace).toEqual({
      __typename: 'LeaveWorkspacePayload',
      memberId: member.id,
    });
    const afterLeaving = await gql('query { currentWorkspaceMember { id } }', {
      cookies: memberUser.cookies,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(afterLeaving);
    expect(afterLeaving.body.data.currentWorkspaceMember).toBeNull();
  });

  it('keeps member writes, invitation management, and grant setters independent', async () => {
    const owner = await createAuthenticatedUser('Explicit permission owner');
    const target = await createAuthenticatedUser('Explicit permission target');
    const workspace = await createWorkspace(
      owner,
      'Explicit permission workspace',
    );
    const member = await addWorkspaceMember(owner, workspace.id, target.email);
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'WorkspaceMember writer',
      permissions: ['WORKSPACE_MEMBER__WRITE'],
    });
    const auth = {
      bearerToken: key.apiKey,
      workspaceId: workspace.id,
      variables: { id: member.id },
    };
    expectNoGraphQLErrors(
      await gql(
        'mutation($id: ID!) { updateWorkspaceMember(id: $id, input: { name: "Updated" }) { id } }',
        auth,
      ),
    );
    for (const operation of [
      'setWorkspaceMemberRoles(id: $id, input: { roles: [MEMBER] })',
      'setWorkspaceMemberPermissions(id: $id, input: { permissions: [] })',
    ]) {
      const response = await gql(
        `mutation($id: ID!) { ${operation} { id } }`,
        auth,
      );
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }
    for (const query of [
      'query { workspaceMember(id: "missing") { id } }',
      'query { workspaceInvitation(id: "missing") { id } }',
    ]) {
      const response = await gql(query, {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
      });
      expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    }
    expect(
      await migrationOrm.em.execute(
        'select roles, permissions from workspace_member where id = ?',
        [member.id],
      ),
    ).toEqual([{ roles: ['member'], permissions: [] }]);
  });

  it('reads invitations with a member API key while preserving workspace RLS', async () => {
    const owner = await createAuthenticatedUser(
      'WorkspaceInvitation API Owner',
    );
    const workspace = await createWorkspace(
      owner,
      'WorkspaceInvitation API Workspace',
    );
    const otherWorkspace = await createWorkspace(
      owner,
      'Other WorkspaceInvitation Workspace',
    );
    const invitation = await createWorkspaceInvitation(owner, workspace.id, {
      email: uniqueEmail('API invitee'),
      roles: ['MEMBER'],
    });
    const otherWorkspaceInvitation = await createWorkspaceInvitation(
      owner,
      otherWorkspace.id,
      {
        email: uniqueEmail('Other API invitee'),
        roles: ['MEMBER'],
      },
    );
    const key = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'WorkspaceInvitation reader',
      permissions: ['WORKSPACE_MEMBER__INVITE'],
    });
    const response = await gql(
      /* GraphQL */ `
        query WorkspaceInvitations($id: ID!, $otherId: ID!) {
          own: workspaceInvitation(id: $id) {
            id
            email
            workspace {
              id
            }
          }
          other: workspaceInvitation(id: $otherId) {
            id
          }
        }
      `,
      {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
        variables: { id: invitation.id, otherId: otherWorkspaceInvitation.id },
      },
    );
    expectNoGraphQLErrors(response);
    expect(response.body.data).toEqual({
      own: {
        id: invitation.id,
        email: invitation.email,
        workspace: { id: workspace.id },
      },
      other: null,
    });
  });

  it('authenticates member API keys with their owning member identity', async () => {
    const owner = await createAuthenticatedUser('API Owner');
    const workspace = await createWorkspace(owner, 'Workspace API Key');
    const createdKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Runtime key',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
      ],
    });

    const byBearer = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
          currentWorkspaceMember {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(byBearer);
    expect(byBearer.body.data.selectedWorkspace).toEqual(workspace);
    expect(byBearer.body.data.currentWorkspaceMember).toEqual({
      id: createdKey.memberId,
    });

    const membersByBearer = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            members(first: 10) {
              edges {
                node {
                  id
                }
              }
            }
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(membersByBearer);
    expect(
      membersByBearer.body.data.selectedWorkspace.members.edges,
    ).not.toHaveLength(0);

    const apiKeyWithWorkspaceHeader = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(apiKeyWithWorkspaceHeader);
    expect(apiKeyWithWorkspaceHeader.body.data.selectedWorkspace).toEqual({
      id: workspace.id,
    });

    const apiKeyCurrentUser = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(apiKeyCurrentUser);
    expect(apiKeyCurrentUser.body.data.currentUser).toEqual({
      id: owner.user.id,
    });

    const serviceAccountKey = await createWorkspaceApiKey(owner, workspace.id, {
      memberId: null,
      name: 'Service runtime key',
      permissions: ['WORKSPACE__READ', 'WORKSPACE_SERVICE_ACCOUNT__READ'],
    });
    const serviceIdentity = await gql(
      'query { currentWorkspaceMember { id type } }',
      {
        bearerToken: serviceAccountKey.apiKey,
        workspaceId: workspace.id,
      },
    );
    expectNoGraphQLErrors(serviceIdentity);
    expect(serviceIdentity.body.data.currentWorkspaceMember).toEqual({
      id: serviceAccountKey.memberId,
      type: 'SERVICE_ACCOUNT',
    });
    const serviceCurrentUser = await gql('query { currentUser { id } }', {
      bearerToken: serviceAccountKey.apiKey,
      workspaceId: workspace.id,
    });
    expectNoGraphQLErrors(serviceCurrentUser);
    expect(serviceCurrentUser.body.data.currentUser).toBeNull();

    const sessionTakesPrecedence = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
        }
      `,
      {
        bearerToken: createdKey.apiKey,
        cookies: owner.cookies,
        workspaceId: workspace.id,
      },
    );

    expectNoGraphQLErrors(sessionTakesPrecedence);
    expect(sessionTakesPrecedence.body.data.currentUser.id).toBe(owner.user.id);

    const touchedKey = await gql(
      /* GraphQL */ `
        query ApiKey($id: ID!) {
          selectedWorkspace {
            apiKey(id: $id) {
              id
              name
              lastUsedAt
              permissions
            }
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: createdKey.entity.id,
        },
      },
    );

    expectNoGraphQLErrors(touchedKey);
    expect(touchedKey.body.data.selectedWorkspace.apiKey).toMatchObject({
      id: createdKey.entity.id,
      name: 'Runtime key',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
      ],
    });
    expect(touchedKey.body.data.selectedWorkspace.apiKey.lastUsedAt).toEqual(
      expect.any(String),
    );

    const renamed = await gql(
      /* GraphQL */ `
        mutation UpdateApiKey($id: ID!, $input: UpdateWorkspaceApiKeyInput!) {
          updateWorkspaceApiKey(id: $id, input: $input) {
            id
            name
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: createdKey.entity.id,
          input: {
            name: 'Renamed runtime key',
            permissions: [
              'WORKSPACE__READ',
              'WORKSPACE_MEMBER__READ',
              'WORKSPACE__UPDATE',
            ],
          },
        },
      },
    );

    expectNoGraphQLErrors(renamed);
    expect(renamed.body.data.updateWorkspaceApiKey).toEqual({
      id: createdKey.entity.id,
      name: 'Renamed runtime key',
    });
  });

  it('authenticates user API keys and intersects them with live membership', async () => {
    const user = await createAuthenticatedUser('User API Owner');
    const outsider = await createAuthenticatedUser('User API Outsider');
    const workspace = await createWorkspace(user, 'User API Workspace');
    const outsiderWorkspace = await createWorkspace(
      outsider,
      'Outsider Workspace',
    );
    const rejectedEscalatedKey = await gql(
      /* GraphQL */ `
        mutation CreateUserApiKey($input: CreateUserApiKeyInput!) {
          createUserApiKey(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: user.cookies,
        variables: {
          input: {
            name: 'Escalated personal key',
            permissions: ['USER__READ'],
          },
        },
      },
    );

    expectGraphQLError(rejectedEscalatedKey);

    const createdKey = await createUserApiKey(user, {
      name: 'Personal automation',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
        'WORKSPACE_MEMBER__WRITE',
      ],
    });

    const authenticated = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            id
          }
          selectedWorkspace {
            id
          }
          currentWorkspaceMember {
            id
          }
          currentSession {
            id
          }
        }
      `,
      { bearerToken: createdKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(authenticated);
    expect(authenticated.body.data.currentUser.id).toBe(user.user.id);
    expect(authenticated.body.data.selectedWorkspace.id).toBe(workspace.id);
    expect(authenticated.body.data.currentWorkspaceMember.id).toEqual(
      expect.any(String),
    );
    expect(authenticated.body.data.currentSession).toBeNull();

    const rejectedCrossWorkspace = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
        }
      `,
      {
        bearerToken: createdKey.apiKey,
        workspaceId: outsiderWorkspace.id,
      },
    );

    expectNoGraphQLErrors(rejectedCrossWorkspace);
    expect(rejectedCrossWorkspace.body.data.selectedWorkspace).toEqual({
      id: outsiderWorkspace.id,
    });

    const listed = await gql(
      /* GraphQL */ `
        query {
          currentUser {
            apiKeys(first: 10) {
              edges {
                node {
                  id
                  name
                }
              }
            }
          }
        }
      `,
      { cookies: user.cookies },
    );

    expectNoGraphQLErrors(listed);
    expect(listed.body.data.currentUser.apiKeys).toMatchObject({
      edges: [
        {
          node: {
            id: createdKey.entity.id,
            name: 'Personal automation',
          },
        },
      ],
    });
  });

  it('prevents user API keys from delegating permissions they do not have', async () => {
    const user = await createAuthenticatedUser('Delegated Key Owner');
    const authenticatingKey = await createUserApiKey(user, {
      name: 'Restricted delegator',
      permissions: ['USER_API_KEY__WRITE', 'WORKSPACE__UPDATE'],
    });
    const targetKey = await createUserApiKey(user, {
      name: 'Delegation target',
      permissions: ['WORKSPACE__UPDATE'],
    });

    const rejectedCreate = await gql(
      /* GraphQL */ `
        mutation CreateUserApiKey($input: CreateUserApiKeyInput!) {
          createUserApiKey(input: $input) {
            apiKey
          }
        }
      `,
      {
        bearerToken: authenticatingKey.apiKey,
        variables: {
          input: {
            name: 'Escalated delegated key',
            permissions: ['WORKSPACE__DELETE'],
          },
        },
      },
    );
    expectGraphQLError(rejectedCreate);

    const rejectedUpdate = await gql(
      /* GraphQL */ `
        mutation UpdateUserApiKey($id: ID!, $input: UpdateUserApiKeyInput!) {
          updateUserApiKey(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        bearerToken: authenticatingKey.apiKey,
        variables: {
          id: targetKey.entity.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        },
      },
    );
    expectGraphQLError(rejectedUpdate);

    const allowedCreate = await gql(
      /* GraphQL */ `
        mutation CreateUserApiKey($input: CreateUserApiKeyInput!) {
          createUserApiKey(input: $input) {
            entity {
              permissions
            }
          }
        }
      `,
      {
        bearerToken: authenticatingKey.apiKey,
        variables: {
          input: {
            name: 'Bounded delegated key',
            permissions: ['WORKSPACE__UPDATE'],
          },
        },
      },
    );

    expectNoGraphQLErrors(allowedCreate);
    expect(allowedCreate.body.data.createUserApiKey.entity.permissions).toEqual(
      ['WORKSPACE__UPDATE'],
    );
  });

  it.each(['user', 'workspace'] as const)(
    'limits %s API-key management to explicitly granted actions and bounded credentials',
    async (scope) => {
      const user = await createAuthenticatedUser(`${scope} key manager`);
      const workspace = await createWorkspace(
        user,
        `${scope} managed workspace`,
      );
      const createKey = (permissions: string[]) =>
        scope === 'user'
          ? createUserApiKey(user, { name: 'Managed key', permissions })
          : createWorkspaceApiKey(user, workspace.id, {
              name: 'Managed key',
              permissions,
            });
      const management = [
        ...(scope === 'workspace' ? ['WORKSPACE__READ'] : []),
        scope === 'user' ? 'USER_API_KEY__READ' : 'WORKSPACE_API_KEY__READ',
        scope === 'user' ? 'USER_API_KEY__WRITE' : 'WORKSPACE_API_KEY__WRITE',
      ];
      const manager = await createKey([...management, 'WORKSPACE__UPDATE']);
      const broader = await createKey([...management, 'WORKSPACE__DELETE']);
      const empty = await createKey([]);
      const narrow = await createKey(['WORKSPACE__UPDATE']);
      const names =
        scope === 'user'
          ? {
              parent: 'currentUser',
              create: 'createUserApiKey',
              update: 'updateUserApiKey',
              revoke: 'revokeUserApiKey',
            }
          : {
              parent: 'selectedWorkspace',
              create: 'createWorkspaceApiKey',
              update: 'updateWorkspaceApiKey',
              revoke: 'revokeWorkspaceApiKey',
            };
      const queries = {
        read: `query($id: ID!) { owner: ${names.parent} { result: apiKey(id: $id) { id permissions revokedAt lastModifiedAt createdBy { id } lastModifiedBy { id } revokedBy { id } } } }`,
        list:
          scope === 'user'
            ? `query { owner: currentUser { result: apiKeys(first: 100) { edges { node { id } } } } }`
            : `query { result: workspaceApiKeys(first: 100) { edges { node { id } } } }`,
        create: `mutation($input: Create${scope === 'user' ? 'User' : 'Workspace'}ApiKeyInput!) { result: ${names.create}(input: $input) { entity { id permissions } } }`,
        update: `mutation($id: ID!, $input: Update${scope === 'user' ? 'User' : 'Workspace'}ApiKeyInput!) { result: ${names.update}(id: $id, input: $input) { id permissions name } }`,
        revoke: `mutation($id: ID!) { result: ${names.revoke}(id: $id) { id revokedAt } }`,
      };
      const memberId = (
        await migrationOrm.em.execute<{ id: string }[]>(
          'select id from workspace_member where workspace_id = ? and user_id = ?',
          [workspace.id, user.user.id],
        )
      )[0].id;
      const call = (
        operation: keyof typeof queries,
        bearerToken: string,
        variables: Record<string, unknown> = {},
      ) =>
        gql(queries[operation], {
          bearerToken,
          workspaceId: workspace.id,
          variables:
            scope === 'workspace' && operation === 'create'
              ? {
                  ...variables,
                  input: { ...(variables.input as object), memberId },
                }
              : variables,
        });
      const expectForbidden = (result: Awaited<ReturnType<typeof gql>>) => {
        expectGraphQLError(result);
        expect(result.body.errors[0].extensions.code).toBe('FORBIDDEN');
      };

      for (const key of [narrow]) {
        expectForbidden(await call('list', key.apiKey));
        expectForbidden(
          await call('read', key.apiKey, { id: broader.entity.id }),
        );
        expectForbidden(
          await call('create', key.apiKey, {
            input: { name: 'Denied', permissions: [] },
          }),
        );
        expectForbidden(
          await call('update', key.apiKey, {
            id: empty.entity.id,
            input: { name: 'Denied' },
          }),
        );
        expectForbidden(
          await call('revoke', key.apiKey, { id: broader.entity.id }),
        );
      }
      const inheritedList = await call('list', empty.apiKey);
      expectNoGraphQLErrors(inheritedList);
      expect(
        (scope === 'user'
          ? inheritedList.body.data.owner.result
          : inheritedList.body.data.result
        ).edges,
      ).toHaveLength(4);
      for (const operation of ['read', 'update', 'revoke'] as const) {
        const result = await call(operation, manager.apiKey, {
          id: empty.entity.id,
          input: { name: 'Denied' },
        });
        if (operation === 'read') {
          expectNoGraphQLErrors(result);
          expect(result.body.data.owner.result).toBeNull();
        } else {
          expectForbidden(result);
        }
      }
      const listed = await call('list', manager.apiKey);
      expectNoGraphQLErrors(listed);
      expect(
        (scope === 'user'
          ? listed.body.data.owner.result
          : listed.body.data.result
        ).edges,
      ).toHaveLength(2);
      expect(
        (scope === 'user'
          ? listed.body.data.owner.result
          : listed.body.data.result
        ).edges
          .map((edge: { node: { id: string } }) => edge.node.id)
          .sort(),
      ).toEqual([manager.entity.id, narrow.entity.id].sort());

      const hiddenKey = await call('read', manager.apiKey, {
        id: broader.entity.id,
      });
      expectNoGraphQLErrors(hiddenKey);
      expect(hiddenKey.body.data.owner.result).toBeNull();
      expectForbidden(
        await call('update', manager.apiKey, {
          id: broader.entity.id,
          input: { permissions: [] },
        }),
      );
      expectForbidden(
        await call('revoke', manager.apiKey, { id: broader.entity.id }),
      );
      expectForbidden(
        await call('create', manager.apiKey, {
          input: { name: 'Escalated', permissions: ['WORKSPACE__DELETE'] },
        }),
      );
      expectForbidden(
        await call('update', manager.apiKey, {
          id: narrow.entity.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        }),
      );

      const delegated = await call('create', manager.apiKey, {
        input: { name: 'Delegated', permissions: ['WORKSPACE__UPDATE'] },
      });
      expectNoGraphQLErrors(delegated);
      const id = delegated.body.data.result.entity.id as string;
      const expectedActorId = scope === 'user' ? user.user.id : memberId;
      const visibleKey = await call('read', manager.apiKey, { id });
      expectNoGraphQLErrors(visibleKey);
      expect(visibleKey.body.data.owner.result).toMatchObject({
        id,
        permissions: ['WORKSPACE__UPDATE'],
        revokedAt: null,
        lastModifiedAt: expect.any(String),
        createdBy: { id: expectedActorId },
        lastModifiedBy: { id: expectedActorId },
        revokedBy: null,
      });
      const renamed = await call('update', manager.apiKey, {
        id,
        input: { name: 'Renamed' },
      });
      expectNoGraphQLErrors(renamed);
      expect(renamed.body.data.result.name).toBe('Renamed');
      expectNoGraphQLErrors(await call('revoke', manager.apiKey, { id }));
      const editAfterRevoke = await call('update', manager.apiKey, {
        id,
        input: { name: 'AfterRevoke' },
      });
      expectGraphQLError(editAfterRevoke);
      expect(editAfterRevoke.body.errors[0].message).toBe('API key is revoked');

      const otherUser = await createAuthenticatedUser(`${scope} other owner`);
      const otherWorkspace = await createWorkspace(
        otherUser,
        `${scope} other workspace`,
      );
      const otherKey =
        scope === 'user'
          ? await createUserApiKey(otherUser, {
              name: 'Other key',
              permissions: [],
            })
          : await createWorkspaceApiKey(otherUser, otherWorkspace.id, {
              name: 'Other key',
              permissions: [],
            });
      const foreignKey = await call('read', manager.apiKey, {
        id: otherKey.entity.id,
      });
      expectNoGraphQLErrors(foreignKey);
      expect(foreignKey.body.data.owner.result).toBeNull();
      const hiddenRevocation = await call('revoke', manager.apiKey, {
        id: otherKey.entity.id,
      });
      expectGraphQLError(hiddenRevocation);
      expect(hiddenRevocation.body.errors[0].extensions.code).toBe('NOT_FOUND');

      // A browser session still manages every key owned by this user/workspace and reads audit actors.
      const sessionRead = await gql(queries.read, {
        cookies: user.cookies,
        workspaceId: workspace.id,
        variables: { id },
      });
      expectNoGraphQLErrors(sessionRead);
      expect(sessionRead.body.data.owner.result).toMatchObject({
        id,
        revokedAt: expect.any(String),
        lastModifiedAt: expect.any(String),
        createdBy: { id: expectedActorId },
        lastModifiedBy: { id: expectedActorId },
        revokedBy: { id: expectedActorId },
      });

      const sessionList = await gql(queries.list, {
        cookies: user.cookies,
        workspaceId: workspace.id,
      });
      expectNoGraphQLErrors(sessionList);
      expect(
        (scope === 'user'
          ? sessionList.body.data.owner.result
          : sessionList.body.data.result
        ).edges,
      ).toHaveLength(5);
    },
  );

  it('enforces workspace API-key permissions and permanent revocation', async () => {
    const owner = await createAuthenticatedUser('Restricted Key Owner');
    const workspace = await createWorkspace(owner, 'Restricted API Workspace');
    const restrictedKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Read workspace key',
      permissions: [
        'WORKSPACE__READ',
        'WORKSPACE_MEMBER__READ',
        'WORKSPACE__UPDATE',
      ],
    });

    const allowed = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
            name
          }
        }
      `,
      { bearerToken: restrictedKey.apiKey, workspaceId: workspace.id },
    );

    expectNoGraphQLErrors(allowed);
    expect(allowed.body.data.selectedWorkspace).toEqual(workspace);

    const updated = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          updateWorkspace(
            id: $workspaceId
            input: { name: "Updated by API Key" }
          ) {
            id
          }
        }
      `,
      {
        bearerToken: restrictedKey.apiKey,
        workspaceId: workspace.id,
        variables: { workspaceId: workspace.id },
      },
    );

    expectNoGraphQLErrors(updated);
    expect(updated.body.data.updateWorkspace).toEqual({
      id: workspace.id,
    });
    expect(
      await migrationOrm.em.execute('select name from workspace where id = ?', [
        workspace.id,
      ]),
    ).toEqual([{ name: 'Updated by API Key' }]);

    const denied = await gql(
      /* GraphQL */ `
        mutation ($workspaceId: ID!) {
          deleteWorkspace(id: $workspaceId) {
            id
          }
        }
      `,
      {
        bearerToken: restrictedKey.apiKey,
        workspaceId: workspace.id,
        variables: { workspaceId: workspace.id },
      },
    );

    expectGraphQLError(denied);

    const disabled = await gql(
      /* GraphQL */ `
        mutation RevokeApiKey($id: ID!) {
          revokeWorkspaceApiKey(id: $id) {
            id
            revokedAt
          }
        }
      `,
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: restrictedKey.entity.id,
        },
      },
    );

    expectNoGraphQLErrors(disabled);
    expect(disabled.body.data.revokeWorkspaceApiKey.revokedAt).toEqual(
      expect.any(String),
    );

    const rejectedDisabledKey = await gql(
      /* GraphQL */ `
        query {
          selectedWorkspace {
            id
          }
        }
      `,
      { bearerToken: restrictedKey.apiKey, workspaceId: workspace.id },
    );

    expect(rejectedDisabledKey.status).toBe(401);
    expect(rejectedDisabledKey.body).toMatchObject({
      message: 'API key is revoked',
      statusCode: 401,
    });
  });

  it('prevents duplicate credentials across owner kinds with a global database constraint', async () => {
    const user = await createAuthenticatedUser('Ambiguous Key Owner');
    const workspace = await createWorkspace(user, 'Ambiguous Keys');
    const personal = await createUserApiKey(user, {
      name: 'Personal',
      permissions: [],
    });
    const shared = await createWorkspaceApiKey(user, workspace.id, {
      name: 'Workspace',
      permissions: [],
    });
    await expect(
      migrationOrm.em
        .getConnection()
        .execute(
          'update api_key set key = (select key from api_key where id = ?) where id = ?',
          [personal.entity.id, shared.entity.id],
        ),
    ).rejects.toThrow(/unique/i);
    const response = await gql('query { currentUser { id } }', {
      bearerToken: personal.apiKey,
    });
    expectNoGraphQLErrors(response);
    expect(response.body.data.currentUser.id).toBe(user.user.id);
  });

  it('prevents workspace administrators from issuing keys above their permissions', async () => {
    const owner = await createAuthenticatedUser('Key Ceiling Owner');
    const administrator = await createAuthenticatedUser(
      'Key Ceiling Administrator',
    );
    const workspace = await createWorkspace(owner, 'Key Ceiling Workspace');
    const member = await addWorkspaceMember(
      owner,
      workspace.id,
      administrator.email,
    );
    await setWorkspaceMemberRoles(owner, workspace.id, member.id, ['ADMIN']);
    await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
      'WORKSPACE_API_KEY__WRITE',
    ]);

    const rejectedCreate = await gql(
      /* GraphQL */ `
        mutation CreateApiKey($input: CreateWorkspaceApiKeyInput!) {
          createWorkspaceApiKey(input: $input) {
            apiKey
          }
        }
      `,
      {
        cookies: administrator.cookies,
        workspaceId: workspace.id,
        variables: {
          input: {
            name: 'Escalated workspace key',
            permissions: ['WORKSPACE__DELETE'],
          },
        },
      },
    );

    expectGraphQLError(rejectedCreate);

    const key = await createWorkspaceApiKey(administrator, workspace.id, {
      name: 'Administrator workspace key',
      permissions: ['WORKSPACE__UPDATE'],
    });
    const rejectedUpdate = await gql(
      /* GraphQL */ `
        mutation UpdateApiKey($id: ID!, $input: UpdateWorkspaceApiKeyInput!) {
          updateWorkspaceApiKey(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: administrator.cookies,
        workspaceId: workspace.id,
        variables: {
          id: key.entity.id,
          input: { permissions: ['WORKSPACE__DELETE'] },
        },
      },
    );

    expectGraphQLError(rejectedUpdate);
  });

  it('validates user and workspace key prefixes through GraphQL and authenticates valid custom prefixes', async () => {
    const owner = await createAuthenticatedUser('Prefix Owner');
    const workspace = await createWorkspace(owner, 'Prefix Workspace');
    for (const prefix of [
      '1a',
      'ABC',
      'aB',
      '-sk',
      '_sk',
      'a\n',
      'a\u0000',
      'é',
      'a😀',
      'a'.repeat(33),
    ]) {
      for (const mutation of ['createWorkspaceApiKey', 'createUserApiKey']) {
        const response = await gql(
          `mutation ($input: Create${mutation === 'createUserApiKey' ? 'User' : 'Workspace'}ApiKeyInput!) { ${mutation}(input: $input) { apiKey } }`,
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: { input: { name: 'Invalid prefix', prefix } },
          },
        );
        expectGraphQLError(response);
        expect(response.body.errors[0].extensions.code).not.toBe(
          'GRAPHQL_VALIDATION_FAILED',
        );
      }
    }
    const connection = migrationOrm.em.getConnection();
    expect(
      await connection.execute(
        "select id from api_key where name = 'Invalid prefix'",
      ),
    ).toEqual([]);
    const memberKey = await createWorkspaceApiKey(owner, workspace.id, {
      name: 'Custom workspace prefix',
      prefix: 'abc123-',
      permissions: ['WORKSPACE__READ'],
    });
    const personalKey = await createUserApiKey(owner, {
      name: 'Custom user prefix',
      prefix: 'a',
      permissions: [],
    });
    expectNoGraphQLErrors(
      await gql('query { selectedWorkspace { id } }', {
        bearerToken: memberKey.apiKey,
      }),
    );
    const personal = await gql('query { currentUser { id } }', {
      bearerToken: personalKey.apiKey,
    });
    expectNoGraphQLErrors(personal);
    expect(personal.body.data.currentUser.id).toBe(owner.user.id);
  });

  it('isolates concurrent cookie, user-key, and member-key requests', async () => {
    const fixtures = await Promise.all(
      ['First Isolated', 'Second Isolated'].map(async (name) => {
        const owner = await createAuthenticatedUser(name);
        const workspace = await createWorkspace(owner, name);
        const userKey = await createUserApiKey(owner, {
          name: `${name} personal key`,
          permissions: [
            'WORKSPACE__READ',
            'WORKSPACE_MEMBER__READ',
            'WORKSPACE__UPDATE',
          ],
        });
        const memberKey = await createWorkspaceApiKey(owner, workspace.id, {
          name: `${name} workspace key`,
          permissions: [
            'WORKSPACE__READ',
            'WORKSPACE_MEMBER__READ',
            'WORKSPACE__UPDATE',
          ],
        });
        return { owner, workspace, userKey, memberKey };
      }),
    );
    const query = /* GraphQL */ `
      query {
        selectedWorkspace {
          id
          name
        }
        currentWorkspaceMember {
          id
        }
        selectedWorkspace {
          members(first: 10) {
            edges {
              node {
                roles
              }
            }
          }
        }
      }
    `;

    for (let round = 0; round < 3; round++) {
      await Promise.all(
        fixtures.flatMap((fixture, index) => {
          const other = fixtures[1 - index];
          const identities: {
            options: GraphQLRequestOptions;
          }[] = [
            {
              options: {
                cookies: fixture.owner.cookies,
                workspaceId: fixture.workspace.id,
              },
            },
            {
              options: {
                bearerToken: fixture.userKey.apiKey,
                workspaceId: fixture.workspace.id,
              },
            },
            {
              options: {
                bearerToken: fixture.memberKey.apiKey,
                workspaceId: fixture.workspace.id,
              },
            },
            {
              // A cookie session takes precedence over a key belonging to another workspace;
              // the explicit workspace header also takes precedence over a stale workspace cookie.
              options: {
                cookies: [
                  ...fixture.owner.cookies,
                  `workspace=${other.workspace.id}`,
                ],
                bearerToken: other.memberKey.apiKey,
                workspaceId: fixture.workspace.id,
              },
            },
          ];
          return identities.map(async ({ options }) => {
            const result = await gql(query, options);
            expectNoGraphQLErrors(result);
            expect(result.body.data.selectedWorkspace).toMatchObject(
              fixture.workspace,
            );
            expect(result.body.data.currentWorkspaceMember).toEqual({
              id: expect.any(String),
            });
            expect(result.body.data.selectedWorkspace.members).toEqual({
              edges: [{ node: { roles: ['OWNER'] } }],
            });
          });
        }),
      );

      const anonymous = await gql(
        'query { selectedWorkspace { members(first: 10) { edges { node { id } } } } }',
      );
      expectNoGraphQLErrors(anonymous);
      expect(anonymous.body.data).toEqual({ selectedWorkspace: null });
    }
  }, 20_000);

  it.each(['session', 'user-api-key'] as const)(
    'rechecks revoked permissions and disabled membership for an existing %s',
    async (authentication) => {
      const owner = await createAuthenticatedUser('Revocation Owner');
      const user = await createAuthenticatedUser('Revocation WorkspaceMember');
      const workspace = await createWorkspace(owner, 'Revocation Workspace');
      const member = await addWorkspaceMember(owner, workspace.id, user.email);
      await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
        'WORKSPACE__UPDATE',
      ]);
      const identity: GraphQLRequestOptions =
        authentication === 'session'
          ? { cookies: user.cookies }
          : {
              bearerToken: (
                await createUserApiKey(user, {
                  name: 'Revocable personal key',
                  permissions: ['WORKSPACE__UPDATE'],
                })
              ).apiKey,
            };
      const rename = (name: string) =>
        gql(
          'mutation ($workspaceId: ID!, $input: UpdateWorkspaceInput!) { updateWorkspace(id: $workspaceId, input: $input) { id } }',
          {
            ...identity,
            workspaceId: workspace.id,
            variables: { input: { name } },
          },
        );
      const allowed = await rename('Allowed before revocation');
      expectNoGraphQLErrors(allowed);
      expect(allowed.body.data.updateWorkspace).toEqual({ id: workspace.id });
      expect(
        await migrationOrm.em.execute(
          'select name from workspace where id = ?',
          [workspace.id],
        ),
      ).toEqual([{ name: 'Allowed before revocation' }]);

      await setWorkspaceMemberPermissions(owner, workspace.id, member.id, []);
      const revoked = await rename('Denied after revocation');
      expectGraphQLError(revoked);
      expect(revoked.body.data).toBeNull();
      expect(revoked.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        }),
      ]);

      await setWorkspaceMemberPermissions(owner, workspace.id, member.id, [
        'WORKSPACE__UPDATE',
      ]);
      expectNoGraphQLErrors(await rename('Allowed after regrant'));
      const disabled = await gql(
        'mutation ($id: ID!, $input: UpdateWorkspaceMemberInput!) { updateWorkspaceMember(id: $id, input: $input) { id } }',
        {
          cookies: owner.cookies,
          workspaceId: workspace.id,
          variables: { id: member.id, input: { status: 'DISABLED' } },
        },
      );
      expectNoGraphQLErrors(disabled);
      const rejected = await rename('Denied after membership disabled');
      expectGraphQLError(rejected);
      expect(rejected.body.data).toBeNull();
      expect(rejected.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        }),
      ]);
      const profile = await gql('query { currentUser { id } }', identity);
      expectNoGraphQLErrors(profile);
      expect(profile.body.data.currentUser.id).toBe(user.user.id);
      expect(
        await migrationOrm.em
          .getConnection()
          .execute('select name from workspace where id = ?', [workspace.id]),
      ).toEqual([{ name: 'Allowed after regrant' }]);
    },
    20_000,
  );

  it.each(['header', 'cookie'] as const)(
    'selects another workspace through a %s without carrying private member scope',
    async (selection) => {
      const owner = await createAuthenticatedUser('Scoped Key Owner');
      const workspace = await createWorkspace(owner, 'Key Workspace');
      const otherWorkspace = await createWorkspace(
        owner,
        'Other Key Workspace',
      );
      const key = await createWorkspaceApiKey(owner, workspace.id, {
        name: 'Workspace-bound key',
        permissions: ['WORKSPACE__READ'],
      });
      const query =
        'query { selectedWorkspace { id name } currentWorkspace { id } currentWorkspaceMember { id } }';
      const selected = await gql(query, {
        bearerToken: key.apiKey,
        ...(selection === 'header'
          ? { workspaceId: otherWorkspace.id }
          : { cookies: [`workspace=${otherWorkspace.id}`] }),
      });
      expectNoGraphQLErrors(selected);
      expect(selected.body.data).toEqual({
        selectedWorkspace: otherWorkspace,
        currentWorkspace: null,
        currentWorkspaceMember: null,
      });
      const denied = await gql(
        'mutation($id: ID!) { updateWorkspace(id: $id, input: {name: "Denied"}) {id} }',
        {
          bearerToken: key.apiKey,
          workspaceId: otherWorkspace.id,
          variables: { id: otherWorkspace.id },
        },
      );
      expectGraphQLError(denied);
      expect(denied.body.errors[0].extensions.code).toBe('FORBIDDEN');
      const unselected = await gql(query, { bearerToken: key.apiKey });
      expectNoGraphQLErrors(unselected);
      expect(unselected.body.data).toEqual({
        selectedWorkspace: null,
        currentWorkspace: null,
        currentWorkspaceMember: null,
      });
      const allowed = await gql(query, {
        bearerToken: key.apiKey,
        workspaceId: workspace.id,
      });
      expectNoGraphQLErrors(allowed);
      expect(allowed.body.data.selectedWorkspace).toEqual(workspace);
      expect(allowed.body.data.currentWorkspace).toEqual({ id: workspace.id });
      expect(allowed.body.data.currentWorkspaceMember).toEqual({
        id: key.memberId,
      });
    },
  );

  /**
   * Returns responses from the concurrent operations after releasing the workspace lock.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param operations - Concurrent operations to execute.
   * @returns Responses from the concurrent operations after releasing the workspace lock.
   */
  async function raceWithWorkspaceLock(
    workspaceId: string,
    operations: (() => PromiseLike<request.Response>)[],
  ) {
    const connection = migrationOrm.em.getConnection();
    const requests: Promise<request.Response>[] = [];
    try {
      await connection.transactional(async (transaction) => {
        await connection.execute(
          'select id from workspace where id = ? for update',
          [workspaceId],
          'all',
          transaction,
        );
        for (const operation of operations) {
          requests.push(Promise.resolve(operation()));
          await vi.waitFor(
            async () => {
              const [waiting] = await connection.execute<{ count: number }[]>(
                `select count(*)::int as count from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%"workspace"%'`,
              );
              expect(waiting.count).toBe(requests.length);
            },
            { timeout: 5000, interval: 20 },
          );
        }
      });
      return await Promise.all(requests);
    } finally {
      await Promise.allSettled(requests);
    }
  }

  /**
   * Returns registered user with credentials and authenticated cookies.
   * @param name - Name used to identify the resource.
   * @param email - Email address used to identify the user.
   * @returns Registered user with credentials and authenticated cookies.
   */
  async function createAuthenticatedUser(
    name: string,
    email = uniqueEmail(name),
  ): Promise<AuthenticatedUser> {
    const password = 'correct-horse-battery-staple';

    const registered = await signUpWithEmail({ name, email, password });

    expect(registered.status).toBe(200);
    await verifyEmail(email);

    const loggedIn = await signInWithEmail({ email, password });
    const cookies = collectSetCookies(loggedIn);

    expect(loggedIn.status).toBe(200);
    expect(cookies.length).toBeGreaterThan(0);

    return {
      cookies,
      email,
      password,
      user: loggedIn.body.user,
    };
  }

  it.each([false, true])(
    'creates an ID-only workspace payload with an existing selection: %s',
    async (selected) => {
      const owner = await createAuthenticatedUser('Workspace payload owner');
      const original = selected
        ? await createWorkspace(owner, 'Original workspace')
        : null;
      const response = await gql(
        `mutation {
          createWorkspace(input: { name: "Payload workspace", slug: "payload-${selected ? 'selected' : 'unselected'}" }) { __typename id }
          ${original ? `updateWorkspace(id: "${original.id}", input: { name: "Original after create" }) { id }` : ''}
        }`,
        {
          cookies: owner.cookies,
          ...(original ? { workspaceId: original.id } : {}),
        },
      );
      expectNoGraphQLErrors(response);
      expect(response.body.data.createWorkspace).toEqual({
        __typename: 'CreateWorkspacePayload',
        id: expect.any(String),
      });
      if (original) {
        expect(response.body.data.updateWorkspace).toEqual({
          id: original.id,
        });
        expect(
          await migrationOrm.em.execute(
            'select name from workspace where id = ?',
            [original.id],
          ),
        ).toEqual([{ name: 'Original after create' }]);
      }
      const id = response.body.data.createWorkspace.id as string;
      const lookup = await gql(
        'query { selectedWorkspace { id name members(first: 1) { edges { node { id } } } } }',
        { cookies: owner.cookies, workspaceId: id },
      );
      expectNoGraphQLErrors(lookup);
      expect(lookup.body.data.selectedWorkspace).toMatchObject({
        id,
        name: 'Payload workspace',
      });
      expect(lookup.body.data.selectedWorkspace.members.edges).toHaveLength(1);
    },
  );

  /**
   * Returns the created workspace fixture.
   * @param user - The user whose account is being accessed.
   * @param name - Name used to identify the resource.
   * @param slug - Unique URL identifier for the workspace.
   * @returns Workspace ID and name.
   */
  async function createWorkspace(
    user: AuthenticatedUser,
    name: string,
    slug = `workspace-${randomUUID().slice(0, 18)}`,
  ): Promise<WorkspaceFixture> {
    const response = await gql(
      /* GraphQL */ `
        mutation CreateWorkspace($input: CreateWorkspaceInput!) {
          createWorkspace(input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        variables: {
          input: { name, slug },
        },
      },
    );

    expectNoGraphQLErrors(response);

    expect(response.body.data.createWorkspace).toEqual({
      id: expect.any(String),
    });
    return { id: response.body.data.createWorkspace.id, name };
  }

  it('rejects invitations to an existing login identity despite private or stale member profiles', async () => {
    const owner = await createAuthenticatedUser('WorkspaceInvitation owner');
    const target = await createAuthenticatedUser('Existing invitee');
    const workspace = await createWorkspace(
      owner,
      'WorkspaceInvitation identity',
    );
    const member = await addWorkspaceMember(owner, workspace.id, target.email);
    const loginEmail = uniqueEmail('Changed login');
    const connection = migrationOrm.em.getConnection();
    await connection.execute('update "user" set email = ? where id = ?', [
      loginEmail,
      target.user.id,
    ]);

    // Workspace ownership does not grant access to the user's private profile.
    const hidden = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { user { id email } } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: member.id },
      },
    );
    expectGraphQLError(hidden);
    expect(hidden.body.data.workspaceMember.user).toBeNull();

    for (const [email, status] of [
      [target.email, 'ACTIVE'],
      [null, 'DISABLED'],
    ] as const) {
      expectNoGraphQLErrors(
        await gql(
          'mutation ($id: ID!, $input: UpdateWorkspaceMemberInput!) { updateWorkspaceMember(id: $id, input: $input) { id } }',
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: { id: member.id, input: { email, status } },
          },
        ),
      );
      const rejected = await gql(
        'mutation ($input: CreateWorkspaceInvitationInput!) { createWorkspaceInvitation(input: $input) { id } }',
        {
          cookies: owner.cookies,
          workspaceId: workspace.id,
          variables: {
            input: {
              email: loginEmail.toUpperCase(),
              roles: ['MEMBER'],
            },
          },
        },
      );
      expect(rejected.body.errors).toEqual([
        expect.objectContaining({ message: 'User is already a member' }),
      ]);
    }
    expect(
      await connection.execute(
        'select id from workspace_invitation where workspace_id = ?',
        [workspace.id],
      ),
    ).toEqual([]);
  });

  it.each([false, true])(
    'accepts an invitation when its email is only another member contact address (registered: %s)',
    async (registered) => {
      const owner = await createAuthenticatedUser('Contact collision owner');
      const workspace = await createWorkspace(owner, 'Contact collision');
      const email = uniqueEmail('Contact collision invitee');
      let invitee = registered
        ? await createAuthenticatedUser('Registered invitee', email)
        : null;
      if (invitee) {
        await createWorkspace(invitee, 'Different membership');
      }
      const connection = migrationOrm.em.getConnection();
      await connection.execute(
        'update workspace_member set email = ? where workspace_id = ? and user_id = ?',
        [email, workspace.id, owner.user.id],
      );
      const invitation = await createWorkspaceInvitation(owner, workspace.id, {
        email,
        roles: ['MEMBER'],
      });
      if (!invitee) {
        expect(
          await connection.execute('select id from "user" where email = ?', [
            email,
          ]),
        ).toEqual([]);
        invitee = await createAuthenticatedUser('New invitee', email);
      }
      const accepted = await gql(
        'mutation ($invitationId: ID!) { acceptWorkspaceInvitation(id: $invitationId) { id memberId workspaceId } }',
        {
          cookies: invitee.cookies,
          variables: { invitationId: invitation.id },
        },
      );
      expectNoGraphQLErrors(accepted);
      expect(accepted.body.data.acceptWorkspaceInvitation).toEqual({
        id: invitation.id,
        memberId: expect.any(String),
        workspaceId: workspace.id,
      });
      expect(
        await connection.execute(
          'select email from workspace_member where id = ?',
          [accepted.body.data.acceptWorkspaceInvitation.memberId],
        ),
      ).toEqual([{ email }]);
      expect(
        await connection.execute(
          'select status from workspace_invitation where id = ?',
          [invitation.id],
        ),
      ).toEqual([{ status: 'accepted' }]);
      // Editing a contact address must allow sharing another member's email too.
      for (const contactEmail of [null, email.toUpperCase()]) {
        const updated = await gql(
          'mutation ($id: ID!, $input: UpdateWorkspaceMemberInput!) { updateWorkspaceMember(id: $id, input: $input) { id } }',
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: {
              id: accepted.body.data.acceptWorkspaceInvitation.memberId,
              input: { email: contactEmail },
            },
          },
        );
        expectNoGraphQLErrors(updated);
        expect(
          await connection.execute(
            'select email from workspace_member where id = ?',
            [updated.body.data.updateWorkspaceMember.id],
          ),
        ).toEqual([{ email: contactEmail === null ? null : email }]);
      }
      const members = await connection.execute<{ user_id: string }[]>(
        'select user_id from workspace_member where workspace_id = ?',
        [workspace.id],
      );
      expect(members.map((member) => member.user_id).sort()).toEqual(
        [owner.user.id, invitee.user.id].sort(),
      );
    },
  );

  it('shares member profiles without exposing or synchronizing private user profiles', async () => {
    const owner = await createAuthenticatedUser('Profile owner');
    const user = await createAuthenticatedUser('Original member profile');
    const peer = await createAuthenticatedUser('Workspace peer');
    const workspace = await createWorkspace(owner, 'Profile workspace');
    const member = await addWorkspaceMember(owner, workspace.id, user.email);
    await addWorkspaceMember(owner, workspace.id, peer.email);
    expectNoGraphQLErrors(
      await gql(
        'mutation { updateCurrentUser(input: { name: "Private renamed profile" }) }',
        { cookies: user.cookies },
      ),
    );
    const update = await gql(
      'mutation ($id: ID!, $input: UpdateWorkspaceMemberInput!) { updateWorkspaceMember(id: $id, input: $input) { id } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: {
          id: member.id,
          input: {
            name: 'Shared member profile',
            email: 'workspace-contact@example.test',
          },
        },
      },
    );
    expectNoGraphQLErrors(update);
    const query = `query ($query: String) {
      selectedWorkspace {
        members(first: 10, query: $query) { edges { node { id name email } } }
        membersCount(query: $query) { count precision }
      }
    }`;
    for (const viewer of [owner, peer]) {
      const options = { cookies: viewer.cookies, workspaceId: workspace.id };
      const visible = await gql(query, {
        ...options,
        variables: { query: 'Shared*' },
      });
      expectNoGraphQLErrors(visible);
      expect(visible.body.data.selectedWorkspace.membersCount).toEqual({
        count: 1,
        precision: 'EXACT',
      });
      expect(visible.body.data.selectedWorkspace.members).toEqual({
        edges: [
          {
            node: {
              id: member.id,
              name: 'Shared member profile',
              email: 'workspace-contact@example.test',
            },
          },
        ],
      });
      for (const search of ['Private*', user.email]) {
        const hidden = await gql(query, {
          ...options,
          variables: { query: search },
        });
        expectNoGraphQLErrors(hidden);
        expect(hidden.body.data.selectedWorkspace.members.edges).toHaveLength(
          0,
        );
        expect(hidden.body.data.selectedWorkspace.membersCount).toEqual({
          count: 0,
          precision: 'EXACT',
        });
      }
      const hiddenUser = await gql(
        'query ($id: ID!) { workspaceMember(id: $id) { name email user { name email } } }',
        { ...options, variables: { id: member.id } },
      );
      expectGraphQLError(hiddenUser);
      expect(hiddenUser.body.data.workspaceMember.user).toBeNull();
      expect(hiddenUser.body.data.workspaceMember.name).toBe(
        'Shared member profile',
      );
    }
    const ownProfile = await gql('query { currentUser { name email } }', {
      cookies: user.cookies,
    });
    expectNoGraphQLErrors(ownProfile);
    expect(ownProfile.body.data.currentUser).toEqual({
      name: 'Private renamed profile',
      email: user.email,
    });

    const foreign = await createWorkspace(owner, 'Other workspace');
    const invisibleWorkspaceMember = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { name email } }',
      {
        cookies: owner.cookies,
        workspaceId: foreign.id,
        variables: { id: member.id },
      },
    );
    expectNoGraphQLErrors(invisibleWorkspaceMember);
    expect(invisibleWorkspaceMember.body.data.workspaceMember).toBeNull();

    await migrationOrm.em
      .getConnection()
      .execute(
        'update "user" set permissions = array[\'user:read\']::text[] where id = ?',
        [owner.user.id],
      );
    const administrator = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { user { name email } } }',
      {
        cookies: owner.cookies,
        workspaceId: workspace.id,
        variables: { id: member.id },
      },
    );
    expectNoGraphQLErrors(administrator);
    expect(administrator.body.data.workspaceMember.user).toEqual({
      name: 'Private renamed profile',
      email: user.email,
    });
  });

  it('rejects invalid update fields before persistence while allowing omission', async () => {
    const owner = await createAuthenticatedUser('Nullable Input Owner');
    const user = await createAuthenticatedUser(
      'Nullable Input WorkspaceMember',
    );
    const workspace = await createWorkspace(owner, 'Nullable Inputs');
    const member = await addWorkspaceMember(owner, workspace.id, user.email);
    const connection = migrationOrm.em.getConnection();
    await connection.execute(
      `update "user" set roles = array['admin'] where id = ?`,
      [owner.user.id],
    );

    for (const [operation, inputType, id, field, sql] of [
      [
        'updateUser',
        'UpdateUserInput',
        user.user.id,
        'email',
        'select email from "user" where id = ?',
      ],
      [
        'updateWorkspace',
        'UpdateWorkspaceInput',
        workspace.id,
        'name',
        'select name from workspace where id = ?',
      ],
      [
        'updateWorkspaceMember',
        'UpdateWorkspaceMemberInput',
        member.id,
        'status',
        'select status from workspace_member where id = ?',
      ],
      [
        'updateUser',
        'UpdateUserInput',
        user.user.id,
        'name',
        'select name from "user" where id = ?',
      ],
      [
        'updateWorkspaceMember',
        'UpdateWorkspaceMemberInput',
        member.id,
        'name',
        'select name from workspace_member where id = ?',
      ],
    ] as const) {
      const mutate = (input: Record<string, unknown>) =>
        gql(
          `mutation($id: ID!, $input: ${inputType}!) { ${operation}(id: $id, input: $input) { id } }`,
          {
            cookies: owner.cookies,
            workspaceId: workspace.id,
            variables: { id, input },
          },
        );
      const before = await connection.execute(sql, [id]);
      const invalidValues =
        field === 'name' ? [null, '', ' \n\t ', 'x'.repeat(256)] : [null];
      for (const invalid of invalidValues) {
        const rejected = await mutate({ [field]: invalid });
        expect(rejected.body.errors).toEqual([
          expect.objectContaining({
            extensions: expect.objectContaining({
              code: 'BAD_USER_INPUT',
              validationErrors: expect.arrayContaining([
                expect.objectContaining({ field: [field] }),
              ]),
            }),
          }),
        ]);
        expect(await connection.execute(sql, [id])).toEqual(before);
      }

      expectNoGraphQLErrors(await mutate({}));
      expect(await connection.execute(sql, [id])).toEqual(before);
      if (field === 'name') {
        expectNoGraphQLErrors(await mutate({ name: '  Trimmed name  ' }));
        expect(await connection.execute(sql, [id])).toEqual([
          { name: 'Trimmed name' },
        ]);
      }
    }

    for (const query of [
      'mutation($id: ID!) { banUser(id: $id, input: null) { id } }',
      'mutation { deleteCurrentUser(input: null) { success } }',
    ]) {
      const rejected = await gql(query, {
        cookies: owner.cookies,
        variables: { id: user.user.id },
      });
      expect(rejected.body.errors).toEqual([
        expect.objectContaining({
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        }),
      ]);
    }
    expect(
      await connection.execute('select banned from "user" where id = ?', [
        user.user.id,
      ]),
    ).toEqual([{ banned: false }]);
    expect(
      await connection.execute('select id from "user" where id = ?', [
        owner.user.id,
      ]),
    ).toEqual([{ id: owner.user.id }]);
    const banned = await gql('mutation($id: ID!) { banUser(id: $id) { id } }', {
      cookies: owner.cookies,
      variables: { id: user.user.id },
    });
    expectNoGraphQLErrors(banned);
    expect(banned.body.data.banUser).toEqual({ id: user.user.id });
    expect(
      await connection.execute('select banned from "user" where id = ?', [
        user.user.id,
      ]),
    ).toEqual([{ banned: true }]);
  });

  /**
   * Returns created workspace membership.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param email - Email address used to identify the user.
   * @returns Created workspace membership.
   */
  async function addWorkspaceMember(
    user: AuthenticatedUser,
    workspaceId: string,
    email: string,
  ) {
    const response = await gql(
      /* GraphQL */ `
        mutation AddWorkspaceMember($input: AddWorkspaceMemberInput!) {
          addWorkspaceMember(input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: {
          input: {
            email,
          },
        },
      },
    );

    expectNoGraphQLErrors(response);

    return await readWorkspaceMember(
      user,
      workspaceId,
      response.body.data.addWorkspaceMember.id,
    );
  }

  /**
   * Returns member data returned by the GraphQL query.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param id - Identifier of the record to access.
   * @returns WorkspaceMember data returned by the GraphQL query.
   */
  async function readWorkspaceMember(
    user: AuthenticatedUser,
    workspaceId: string,
    id: string,
  ) {
    const response = await gql(
      'query ($id: ID!) { workspaceMember(id: $id) { id roles permissions status name email } }',
      { cookies: user.cookies, workspaceId, variables: { id } },
    );
    expectNoGraphQLErrors(response);
    return response.body.data.workspaceMember as {
      id: string;
      roles: string[];
      permissions: string[];
      status: string;
      name: string;
      email: string | null;
    };
  }

  /**
   * Returns member data after the role update.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param id - Identifier of the record to access.
   * @param roles - Role names to assign.
   * @returns WorkspaceMember data after the role update.
   */
  async function setWorkspaceMemberRoles(
    user: AuthenticatedUser,
    workspaceId: string,
    id: string,
    roles: string[],
  ) {
    const response = await gql(
      /* GraphQL */ `
        mutation SetWorkspaceMemberRoles(
          $id: ID!
          $input: SetWorkspaceMemberRolesInput!
        ) {
          setWorkspaceMemberRoles(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: { id, input: { roles } },
      },
    );

    expectNoGraphQLErrors(response);
    return await readWorkspaceMember(user, workspaceId, id);
  }

  /**
   * Returns member data after the permission update.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param id - Identifier of the record to access.
   * @param permissions - Permission names to apply.
   * @returns WorkspaceMember data after the permission update.
   */
  async function setWorkspaceMemberPermissions(
    user: AuthenticatedUser,
    workspaceId: string,
    id: string,
    permissions: string[],
  ) {
    const response = await gql(
      /* GraphQL */ `
        mutation SetWorkspaceMemberPermissions(
          $id: ID!
          $input: SetWorkspaceMemberPermissionsInput!
        ) {
          setWorkspaceMemberPermissions(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: { id, input: { permissions } },
      },
    );

    expectNoGraphQLErrors(response);
    return await readWorkspaceMember(user, workspaceId, id);
  }

  /**
   * Returns created invitation as returned by the follow-up query.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param input - Requested field values for the operation.
   * @param input.email - Email address that receives the invitation.
   * @param input.roles - Roles to grant when the invitation is accepted.
   * @returns Created invitation as returned by the follow-up query.
   */
  async function createWorkspaceInvitation(
    user: AuthenticatedUser,
    workspaceId: string,
    input: { email: string; roles: string[] },
  ) {
    const response = await gql(
      /* GraphQL */ `
        mutation CreateWorkspaceInvitation(
          $input: CreateWorkspaceInvitationInput!
        ) {
          createWorkspaceInvitation(input: $input) {
            id
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: {
          input,
        },
      },
    );

    expectNoGraphQLErrors(response);

    const lookup = await gql(
      'query ($id: ID!) { workspaceInvitation(id: $id) { id email expiresAt roles status } }',
      {
        cookies: user.cookies,
        workspaceId,
        variables: { id: response.body.data.createWorkspaceInvitation.id },
      },
    );
    expectNoGraphQLErrors(lookup);
    return lookup.body.data.workspaceInvitation as {
      id: string;
      email: string;
      expiresAt: string;
      roles: string[];
      status: string;
    };
  }

  /**
   * Returns created key metadata and its one-time plaintext credential.
   * @param user - The user whose account is being accessed.
   * @param workspaceId - Identifier of the workspace that scopes the operation.
   * @param input - Requested field values for the operation.
   * @param input.expiresAt - Expiration time for the new API key.
   * @param input.memberId - WorkspaceMember that will own the API key.
   * @param input.name - Display name for the new API key.
   * @param input.permissions - Permissions requested for the API key.
   * @param input.prefix - Prefix for the generated API key.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  async function createWorkspaceApiKey(
    user: AuthenticatedUser,
    workspaceId: string,
    input: {
      expiresAt?: string;
      memberId?: string | null;
      name: string;
      permissions?: string[];
      prefix?: string;
    },
  ) {
    let memberId = (
      await migrationOrm.em.execute<{ id: string }[]>(
        'select id from workspace_member where workspace_id = ? and user_id = ?',
        [workspaceId, user.user.id],
      )
    )[0].id;
    if (input.memberId === null) {
      const account = await gql(
        'mutation ($input: AddWorkspaceMemberInput!) { addWorkspaceMember(input: $input) { id } }',
        {
          cookies: user.cookies,
          workspaceId,
          variables: {
            input: {
              type: 'SERVICE_ACCOUNT',
              name: input.name,
              ...(input.permissions?.length
                ? { roles: [], permissions: input.permissions }
                : {}),
            },
          },
        },
      );
      expectNoGraphQLErrors(account);
      memberId = account.body.data.addWorkspaceMember.id;
    }
    const response = await gql(
      /* GraphQL */ `
        mutation CreateApiKey($input: CreateWorkspaceApiKeyInput!) {
          createWorkspaceApiKey(input: $input) {
            apiKey
            entity {
              id
              name
              revokedAt
              permissions
              prefix
              start
            }
          }
        }
      `,
      {
        cookies: user.cookies,
        workspaceId,
        variables: {
          input: {
            ...input,
            memberId: input.memberId ?? memberId,
          },
        },
      },
    );

    expectNoGraphQLErrors(response);
    expect(response.body.data.createWorkspaceApiKey.apiKey).toMatch(
      new RegExp(`^${input.prefix ?? 'ws_'}[A-Za-z0-9_-]{64}$`),
    );
    expect(response.body.data.createWorkspaceApiKey.entity).toMatchObject({
      revokedAt: null,
      permissions: input.permissions ?? [],
      prefix: input.prefix ?? 'ws_',
      start: response.body.data.createWorkspaceApiKey.apiKey.slice(0, 8),
    });

    return {
      ...response.body.data.createWorkspaceApiKey,
      memberId: input.memberId ?? memberId,
    } as {
      apiKey: string;
      memberId: string;
      entity: {
        id: string;
        name: string;
        revokedAt: string | null;
        permissions: string[];
        prefix: string;
        start: string;
      };
    };
  }

  /**
   * Returns created key metadata and its one-time plaintext credential.
   * @param user - The user whose account is being accessed.
   * @param input - Requested field values for the operation.
   * @param input.expiresAt - Expiration time for the new API key.
   * @param input.name - Display name for the new API key.
   * @param input.permissions - Permissions requested for the API key.
   * @param input.prefix - Prefix for the generated API key.
   * @returns Created key metadata and its one-time plaintext credential.
   */
  async function createUserApiKey(
    user: AuthenticatedUser,
    input: {
      expiresAt?: string;
      name: string;
      permissions?: string[];
      prefix?: string;
    },
  ) {
    const response = await gql(
      /* GraphQL */ `
        mutation CreateUserApiKey($input: CreateUserApiKeyInput!) {
          createUserApiKey(input: $input) {
            apiKey
            entity {
              id
              name
              revokedAt
              permissions
              prefix
              start
            }
          }
        }
      `,
      {
        cookies: user.cookies,
        variables: { input },
      },
    );

    expectNoGraphQLErrors(response);
    expect(response.body.data.createUserApiKey.apiKey).toMatch(
      new RegExp(`^${input.prefix ?? 'user_'}[A-Za-z0-9_-]{64}$`),
    );
    return response.body.data.createUserApiKey as {
      apiKey: string;
      entity: {
        id: string;
        name: string;
      };
    };
  }

  /**
   * Returns graphQL HTTP request with authentication and workspace headers applied.
   * @param query - GraphQL operation to execute.
   * @param options - Configuration for this operation.
   * @returns GraphQL HTTP request with authentication and workspace headers applied.
   */
  function gql(query: string, options: GraphQLRequestOptions = {}) {
    const req = request(baseUrl)
      .post('/api/graphql')
      .agent(graphqlAgent)
      .send({
        query,
        variables: { workspaceId: options.workspaceId, ...options.variables },
      });

    if (options.cookies) {
      req.set('Cookie', toCookieHeader(options.cookies));
    }

    if (options.workspaceId) {
      req.set('x-workspace', options.workspaceId);
    }

    if (options.bearerToken) {
      req.set('Authorization', `Bearer ${options.bearerToken}`);
    }

    return req;
  }

  /**
   * Returns hTTP request that registers the supplied credentials.
   * @param input - Requested field values for the operation.
   * @returns HTTP request that registers the supplied credentials.
   */
  function signUpWithEmail(input: EmailSignUpInput) {
    return request(baseUrl).post('/api/auth/sign-up/email').send(input);
  }

  /**
   * Returns hTTP request that authenticates the supplied credentials.
   * @param input - Requested field values for the operation.
   * @returns HTTP request that authenticates the supplied credentials.
   */
  function signInWithEmail(input: EmailSignInInput) {
    return request(baseUrl).post('/api/auth/sign-in/email').send(input);
  }

  /**
   * Follows the verification URL sent to the test user.
   * @param email - Address whose verification email is awaited.
   */
  async function verifyEmail(email: string): Promise<void> {
    const verificationUrl = await waitForEmailUrl(
      email,
      'Verify your email address',
    );
    const url = new URL(verificationUrl);
    const response = await request(baseUrl).get(`${url.pathname}${url.search}`);

    expect(response.status).toBe(302);
  }
});

interface EmailSignInInput {
  email: string;
  password: string;
}

interface EmailSignUpInput extends EmailSignInInput {
  name: string;
}

interface GraphQLRequestOptions {
  bearerToken?: string;
  cookies?: string[];
  workspaceId?: string;
  variables?: Record<string, unknown>;
}

interface MailpitMessageSummary {
  ID: string;
  Subject: string;
  To: {
    Address: string;
  }[];
}

interface MailpitMessagesResponse {
  messages: MailpitMessageSummary[];
}

interface MailpitMessage {
  Text: string;
}

/**
 * Returns email address unique to this test process and invocation.
 * @param seed - Label used to generate a unique test email address.
 * @returns Email address unique to this test process and invocation.
 */
function uniqueEmail(seed: string) {
  const normalizedSeed = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  uniqueCounter += 1;

  return `${normalizedSeed}-${process.pid}-${Date.now()}-${uniqueCounter}@example.com`;
}

/**
 * Returns uRL extracted from the matching delivered email.
 * @param email - Email address used to identify the user.
 * @param subject - Resource instance or type to authorize.
 * @returns URL extracted from the matching delivered email.
 */
async function waitForEmailUrl(
  email: string,
  subject: string,
): Promise<string> {
  const timeoutAt = Date.now() + 5_000;

  while (Date.now() < timeoutAt) {
    const messagesResponse = await fetch(`${mailpitUrl}/api/v1/messages`);
    if (!messagesResponse.ok) {
      throw new Error(`Mailpit returned ${messagesResponse.status}`);
    }

    const { messages } =
      (await messagesResponse.json()) as MailpitMessagesResponse;
    const message = messages.find(
      (candidate) =>
        candidate.Subject === subject &&
        candidate.To.some((recipient) => recipient.Address === email),
    );

    if (message) {
      const messageResponse = await fetch(
        `${mailpitUrl}/api/v1/message/${message.ID}`,
      );
      if (!messageResponse.ok) {
        throw new Error(`Mailpit returned ${messageResponse.status}`);
      }

      const { Text: text } = (await messageResponse.json()) as MailpitMessage;
      const match = /https?:\/\/\S+/u.exec(text);
      if (match?.[0]) {
        return match[0];
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error(`${subject} email was not received for ${email}`);
}

/**
 * Returns cookie name-value pairs returned by the response.
 * @param response - HTTP response to inspect or update.
 * @returns Cookie name-value pairs returned by the response.
 */
function collectSetCookies(response: request.Response) {
  return collectRawSetCookies(response).map((cookie) => cookie.split(';')[0]);
}

/**
 * Returns unmodified Set-Cookie header values.
 * @param response - HTTP response to inspect or update.
 * @returns Unmodified Set-Cookie header values.
 */
function collectRawSetCookies(response: request.Response): string[] {
  const header = response.headers['set-cookie'];
  return header ? (Array.isArray(header) ? header : [header]) : [];
}

/**
 * Asserts that the GraphQL response completed without errors.
 * @param response - HTTP response to inspect or update.
 */
function expectNoGraphQLErrors(response: request.Response) {
  expect(response.body.errors).toBeUndefined();
}

/**
 * Asserts that the GraphQL response contains an error.
 * @param response - HTTP response to inspect or update.
 */
function expectGraphQLError(response: request.Response) {
  expect(response.body.errors).toEqual(expect.any(Array));
  expect(response.body.errors.length).toBeGreaterThan(0);
}

/**
 * Returns cookie request header assembled from the collected values.
 * @param cookies - Cookie values collected from HTTP responses.
 * @returns Cookie request header assembled from the collected values.
 */
function toCookieHeader(cookies: string[]) {
  return cookies.map((cookie) => cookie.split(';')[0]).join('; ');
}

/**
 * Applies the integration test database migrations.
 * @param orm - MikroORM instance used for persistence.
 */
async function applyMigrations(orm: AdminOrm) {
  const migrationFiles = (
    await readdir(`${process.cwd()}/src/database/migrations`)
  )
    .filter((file) => /^Migration.*\.ts$/.test(file))
    .sort();

  for (const file of migrationFiles) {
    const migrationModule = await import(
      pathToFileURL(`${process.cwd()}/src/database/migrations/${file}`).href
    );
    const Migration = Object.values(migrationModule).find(
      (value) =>
        typeof value === 'function' && value.name.startsWith('Migration'),
    ) as MigrationConstructor | undefined;

    if (!Migration) {
      throw new Error(`Migration class not found in ${file}`);
    }

    const migration = new Migration(orm.em.getDriver(), orm.config);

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
}

/**
 * Creates the isolated integration test database.
 */
async function createDatabase() {
  const orm = await adminOrm(adminDatabaseUrl);

  try {
    await orm.em
      .getConnection()
      .execute(`CREATE DATABASE "${databaseName}" WITH ENCODING 'UTF8'`);
  } finally {
    await orm.close(true);
  }
}

/**
 * Drops the isolated integration test database.
 */
async function dropDatabase() {
  const orm = await adminOrm(adminDatabaseUrl);

  try {
    await orm.em.getConnection().execute(
      /* SQL */ `
        SELECT pg_terminate_backend(pid)
        FROM pg_stat_activity
        WHERE datname = ?;
      `,
      [databaseName],
    );
    await orm.em
      .getConnection()
      .execute(`DROP DATABASE IF EXISTS "${databaseName}"`);
  } finally {
    await orm.close(true);
  }
}

/**
 * Returns database connection used to manage the integration test database.
 * @param clientUrl - Database connection URL.
 * @returns Database connection used to manage the integration test database.
 */
function adminOrm(clientUrl: string) {
  return MikroORM.init({
    driver: PostgreSqlDriver,
    clientUrl,
    entities: [DbProbeSchema],
    allowGlobalContext: true,
  });
}

/**
 * Returns connection URL targeting the named database.
 * @param name - Name used to identify the resource.
 * @returns Connection URL targeting the named database.
 */
function databaseUrlFor(name: string) {
  const url = new URL(adminDatabaseUrl);
  url.pathname = `/${name}`;

  return url.toString();
}

/**
 * Configures environment variables for the integration test server.
 */
function setTestEnv() {
  for (const key of envKeys) {
    oldEnv.set(key, process.env[key]);
  }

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
  process.env.APP_URL = 'http://127.0.0.1';
  process.env.AUTH_URL = 'http://127.0.0.1';
  process.env.APP_SECRET = '1oAdy3zpD3S0t1AdAqPTlj4Hhkyx83pT2UlNGfS4P2c';
  process.env.AUTH_SECRET = 'R4vWrEDXeeor7VzGzQsdbQobOFtv2nRrlhOVTGpOteA';
  process.env.AUTH_GITHUB_ENABLED = 'true';
  process.env.AUTH_GITHUB_CLIENT_ID = 'github-client-id';
  process.env.AUTH_GITHUB_CLIENT_SECRET = 'github-client-secret';
  process.env.AUTH_OIDC_ENABLED = 'false';
  process.env.SMTP_URL =
    process.env.SERVER_E2E_SMTP_URL ?? 'smtp://127.0.0.1:31025';
}

/**
 * Restores environment variables changed by the test.
 */
function restoreEnv() {
  for (const [key, value] of oldEnv.entries()) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, key);
    } else {
      process.env[key] = value;
    }
  }

  oldEnv.clear();
}

/**
 * Returns environment variables used to start the test server.
 * @returns Environment variables used to start the test server.
 */
function createServerEnv() {
  const env = { ...process.env };

  delete env.NODE_OPTIONS;
  delete env.JEST_WORKER_ID;
  delete env.TS_NODE_COMPILER_OPTIONS;
  delete env.TS_NODE_PROJECT;
  delete env.TS_JEST;
  delete env.VITEST;
  delete env.VITEST_POOL_ID;
  delete env.VITEST_WORKER_ID;

  return env;
}

/**
 * Returns unused local TCP port.
 * @returns Unused local TCP port.
 */
async function getFreePort() {
  return await new Promise<number>((resolve, reject) => {
    const server = createServer();

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();

      if (!address || typeof address === 'string') {
        server.close(() => {
          reject(new Error('Unable to allocate a port'));
        });
        return;
      }

      const { port } = address;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

/**
 * Waits for the test server to accept requests or fail startup.
 * @param baseUrl - Base URL of the test server.
 * @param serverProcess - Child process running the test server.
 * @param getServerOutput - Callback that retrieves captured server output.
 * @returns Result of the authorized operation.
 */
async function waitForServer(
  baseUrl: string,
  serverProcess: ChildProcessWithoutNullStreams,
  getServerOutput: () => string,
) {
  const timeoutAt = Date.now() + 60_000;
  let lastError: unknown;

  while (Date.now() < timeoutAt) {
    try {
      const response = await fetch(`${baseUrl}/api/auth/ok`);

      if (response.ok) {
        return;
      }
    } catch (error) {
      lastError = error;
    }

    if (serverProcess.exitCode !== null || serverProcess.signalCode !== null) {
      throw new Error(
        `Server exited before becoming ready:\n${getServerOutput()}`,
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }

  throw new Error(
    `Server did not become ready: ${formatUnknownError(lastError)}\n${getServerOutput()}`,
  );
}

/**
 * Returns readable representation of the failure.
 * @param error - Failure value to inspect.
 * @returns Readable representation of the failure.
 */
function formatUnknownError(error: unknown) {
  if (error instanceof Error) {
    return error.stack ?? error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return JSON.stringify(error) ?? 'unknown error';
}

/**
 * Stops the child process running the integration test server.
 * @param serverProcess - Child process running the test server.
 * @returns Result of the authorized operation.
 */
async function stopServer(serverProcess: ChildProcessWithoutNullStreams) {
  if (serverProcess.exitCode !== null || serverProcess.signalCode !== null) {
    return;
  }

  await new Promise<void>((resolve) => {
    serverProcess.once('exit', () => {
      resolve();
    });
    serverProcess.kill('SIGTERM');
    setTimeout(() => {
      if (
        serverProcess.exitCode === null &&
        serverProcess.signalCode === null
      ) {
        serverProcess.kill('SIGKILL');
      }
    }, 5_000).unref();
  });
}

/**
 * Builds a submit-message request using the AI SDK chat route format.
 * @param text - The latest user message.
 * @param threadId - Existing thread, if continuing a conversation.
 * @returns A chat request carrying the new message only.
 */
function agentChatBody(text: string, threadId?: string) {
  return {
    trigger: 'submit-message',
    ...(threadId && { id: threadId, memory: { thread: threadId } }),
    messages: [
      { id: randomUUID(), role: 'user', parts: [{ type: 'text', text }] },
    ],
  };
}
