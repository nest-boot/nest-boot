import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdir, rm, writeFile } from 'node:fs/promises';
import { Agent, createServer as createHttpServer } from 'node:http';
import { createServer } from 'node:net';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { Migration } from '@mikro-orm/migrations';
import {
  EntitySchema,
  MikroORM,
  PostgreSqlDriver,
} from '@mikro-orm/postgresql';
import { QueueManager } from '@nest-boot/queue';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';

import { startWorkspaceAgentModel } from './workspace-agent-model.fixture.js';

interface DbProbe {
  id: number;
}

const DbProbeSchema = new EntitySchema<DbProbe>({
  name: 'ExampleServerE2eDbProbe',
  tableName: 'example_server_e2e_db_probe',
  properties: { id: { type: 'number', primary: true } },
});

const adminDatabaseUrl =
  process.env.SERVER_E2E_DATABASE_URL ??
  'postgresql://postgres:secret@localhost:35432/postgres';
const mailpitUrl =
  process.env.SERVER_E2E_MAILPIT_URL ?? 'http://127.0.0.1:38025';
const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const extraResetEnvKeys = [
  'DB_URL',
  'S3_ENDPOINT_URL',
  'S3_INTERNAL_ENDPOINT_URL',
  'PORT',
  'AUTH_OIDC_CLIENT_ID',
  'AUTH_OIDC_CLIENT_SECRET',
  'AUTH_OIDC_DISCOVERY_URL',
] as const;

let uniqueCounter = 0;

/** Matches canonical UUIDv7 identifiers emitted by the example server. */
export const uuidV7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Options accepted by the e2e GraphQL request helper. */
export interface GraphQLRequestOptions {
  bearerToken?: string;
  cookies?: string[];
  workspaceId?: string;
  variables?: Record<string, unknown>;
}

type AdminOrm = Awaited<ReturnType<typeof adminOrm>>;

type MigrationConstructor = new (
  driver: ReturnType<AdminOrm['em']['getDriver']>,
  config: AdminOrm['config'],
) => Migration;

interface MailpitMessagesResponse {
  messages: { ID: string; Subject: string; To: { Address: string }[] }[];
}

/** Shared server, database, storage, and GraphQL context for an e2e suite. */
export type PostgresE2eContext = ReturnType<typeof createPostgresE2eContext>;

const sharedDatabaseName = `nest_boot_e2e_${process.pid}_${randomUUID().slice(0, 8)}`;
const sharedDatabaseUrl = databaseUrlFor(sharedDatabaseName);
const sharedOldEnv = new Map<string, string | undefined>();
const sharedImageFixtures = new Map<string, Buffer>();
const sharedTemporaryImageTokens = new Map<string, string>();
const sharedBlockedFileDeletes = new Set<string>();
const sharedState = {
  migrationOrm: undefined as unknown as AdminOrm,
  baseUrl: '',
  storageBaseUrl: '',
  serverOutput: '',
  workspaceAgentModel: undefined as unknown as Awaited<
    ReturnType<typeof startWorkspaceAgentModel>
  >,
};
let sharedFileStorage: ReturnType<typeof createMockStorageServer> | undefined;
let sharedServerProcess: ChildProcessWithoutNullStreams | undefined;
let sharedBootPromise: Promise<void> | undefined;
let sharedShutdownPromise: Promise<void> | undefined;
let sharedClientIndex = 0;
let completedSharedSuites = 0;

/**
 * Persists the active server PID and database name so Vitest `globalSetup` teardown can clean up once after all suites finish.
 * @param manifest - Runtime identifiers to record.
 * @param manifest.databaseName - Temporary PostgreSQL database name.
 * @param manifest.pid - Spawned server process identifier, when started.
 */
async function writeRuntimeManifest(manifest: {
  databaseName: string;
  pid?: number;
}): Promise<void> {
  const manifestPath = process.env.SERVER_E2E_RUNTIME_MANIFEST;
  if (!manifestPath) {
    return;
  }
  await writeFile(manifestPath, JSON.stringify(manifest), 'utf8');
}

/**
 * Lazily boots the shared PostgreSQL database, migrations, mock S3 server, mock LLM server, and `dist/server/server.js` process once per worker.
 * @returns Promise resolving when the shared test server is ready.
 */
function ensureSharedRuntime(): Promise<void> {
  sharedBootPromise ??= (async () => {
    let createdDatabase = false;
    try {
      setTestEnv(sharedOldEnv, sharedDatabaseName, sharedDatabaseUrl);
      await writeRuntimeManifest({ databaseName: sharedDatabaseName });
      await createDatabase(sharedDatabaseName);
      createdDatabase = true;
      sharedState.migrationOrm = await adminOrm(sharedDatabaseUrl);
      await applyMigrations(sharedState.migrationOrm);

      const port = await getFreePort();
      process.env.PORT = String(port);
      sharedState.baseUrl = `http://127.0.0.1:${port}`;
      process.env.AUTH_URL = sharedState.baseUrl;
      sharedState.workspaceAgentModel = await startWorkspaceAgentModel();
      sharedState.workspaceAgentModel.server.unref();

      const fileStorage = createMockStorageServer(
        sharedImageFixtures,
        sharedTemporaryImageTokens,
        sharedBlockedFileDeletes,
        () => sharedState.storageBaseUrl,
      );
      sharedFileStorage = fileStorage;
      await new Promise<void>((resolve) =>
        fileStorage.listen(0, '127.0.0.1', resolve),
      );
      fileStorage.unref();
      const address = fileStorage.address();
      if (!address || typeof address === 'string') {
        throw new Error(
          'The test storage server is not listening on a TCP port',
        );
      }
      sharedState.storageBaseUrl = `http://127.0.0.1:${address.port}`;
      Object.assign(process.env, {
        S3_ENDPOINT_URL: sharedState.storageBaseUrl,
        S3_INTERNAL_ENDPOINT_URL: sharedState.storageBaseUrl,
      });

      sharedServerProcess = spawn(
        process.execPath,
        ['--trace-uncaught', 'dist/server/server.js'],
        {
          cwd: packageRoot,
          env: {
            ...createServerEnv(),
            AGENT_MODEL: 'anthropic/claude-sonnet-4-6',
            ANTHROPIC_BASE_URL: sharedState.workspaceAgentModel.url,
            ANTHROPIC_API_KEY: 'local-test',
          },
        },
      );
      await writeRuntimeManifest({
        databaseName: sharedDatabaseName,
        pid: sharedServerProcess.pid,
      });
      sharedServerProcess.stdout.on('data', (chunk: Buffer) => {
        sharedState.serverOutput += chunk.toString();
      });
      sharedServerProcess.stderr.on('data', (chunk: Buffer) => {
        sharedState.serverOutput += chunk.toString();
      });

      await waitForServer(
        sharedState.baseUrl,
        sharedServerProcess,
        () => sharedState.serverOutput,
      );
    } catch (error) {
      if (sharedServerProcess) {
        await stopServer(sharedServerProcess);
        sharedServerProcess = undefined;
      }
      sharedState.workspaceAgentModel?.server.close();
      sharedFileStorage?.close();
      sharedFileStorage = undefined;
      if (sharedState.migrationOrm) {
        await sharedState.migrationOrm.close(true);
      }
      if (createdDatabase) {
        await dropDatabase(sharedDatabaseName);
      }
      if (process.env.SERVER_E2E_RUNTIME_MANIFEST) {
        await rm(process.env.SERVER_E2E_RUNTIME_MANIFEST, { force: true });
      }
      restoreEnv(sharedOldEnv);
      sharedBootPromise = undefined;
      throw error;
    }
  })();
  return sharedBootPromise;
}

/**
 * Stops the shared child server inside the worker before Vitest collects V8 subprocess coverage, then drops the temporary database.
 * @returns Promise resolving once the shared runtime has been torn down.
 */
function shutdownSharedRuntime(): Promise<void> {
  sharedShutdownPromise ??= (async () => {
    if (sharedServerProcess) {
      await stopServer(sharedServerProcess);
      sharedServerProcess = undefined;
    }
    sharedState.workspaceAgentModel?.server.close();
    sharedFileStorage?.close();
    sharedFileStorage = undefined;
    if (sharedState.migrationOrm) {
      await sharedState.migrationOrm.close(true);
    }
    await dropDatabase(sharedDatabaseName);
    if (process.env.SERVER_E2E_RUNTIME_MANIFEST) {
      await rm(process.env.SERVER_E2E_RUNTIME_MANIFEST, { force: true });
    }
    restoreEnv(sharedOldEnv);
    sharedBootPromise = undefined;
  })();
  return sharedShutdownPromise;
}

/**
 * Registers shared PostgreSQL, mock S3, and child-server startup hooks plus per-test loopback IP isolation for an e2e spec file.
 * @returns Context exposing live server state, mock storage maps, GraphQL helper, and queue worker runners.
 */
export function createPostgresE2eContext() {
  let graphqlAgent: Agent;
  let retentionWorker: INestApplicationContext | undefined;

  beforeAll(async () => {
    await ensureSharedRuntime();
  });

  afterAll(async () => {
    completedSharedSuites += 1;
    const expectedSuites = Number(process.env.SERVER_E2E_SUITE_COUNT ?? '0');
    if (expectedSuites > 0 && completedSharedSuites >= expectedSuites) {
      await shutdownSharedRuntime();
    }
  }, 30_000);

  beforeEach(() => {
    // Independent cases get their own per-IP rate limit budget across the shared worker.
    graphqlAgent = new Agent({
      localAddress: `127.0.${Math.floor(sharedClientIndex / 254)}.${(sharedClientIndex % 254) + 1}`,
    });
    sharedClientIndex++;
  });

  afterEach(async () => {
    graphqlAgent?.destroy();
    await retentionWorker?.close();
    retentionWorker = undefined;
  });

  /**
   * Starts the file and schedule consumers for this test database.
   * @returns The worker application context.
   */
  async function startWorker() {
    if (!retentionWorker) {
      const { AppModule } = await import('../src/app/app.module.js');
      retentionWorker = await NestFactory.createApplicationContext(AppModule, {
        logger: false,
        abortOnError: false,
      });
      await retentionWorker.get(QueueManager).start(['schedule', 'file']);
    }
    return retentionWorker;
  }

  /**
   * Promotes the next registered executions so retention runs without waiting for the hour.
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
    const delayed = await queue.getDelayed();
    for (const name of names) {
      const job = delayed.find((entry) => entry.repeatJobKey === name);
      assert.isDefined(job, `Expected a scheduled execution for ${name}`);
      await Promise.all([
        job.waitUntilFinished(queue.queueEvents, 5_000),
        job.promote(),
      ]);
    }
  }

  /**
   * Returns GraphQL HTTP request with authentication and workspace headers applied.
   * @param query - GraphQL operation to execute.
   * @param options - Configuration for this operation.
   * @returns GraphQL HTTP request with authentication and workspace headers applied.
   */
  function gql(query: string, options: GraphQLRequestOptions = {}) {
    const req = request(sharedState.baseUrl)
      .post('/graphql')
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

  return Object.assign(sharedState, {
    databaseName: sharedDatabaseName,
    databaseUrl: sharedDatabaseUrl,
    imageFixtures: sharedImageFixtures,
    temporaryImageTokens: sharedTemporaryImageTokens,
    blockedFileDeletes: sharedBlockedFileDeletes,
    gql,
    startWorker,
    runRetentionSchedules,
  });
}

/**
 * Returns email address unique to this test process and invocation.
 * @param seed - Label used to generate a unique test email address.
 * @returns Email address unique to this test process and invocation.
 */
export function uniqueEmail(seed: string) {
  const normalizedSeed = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  uniqueCounter += 1;

  return `${normalizedSeed}-${process.pid}-${Date.now()}-${uniqueCounter}@example.com`;
}

/**
 * Returns URL extracted from the matching delivered email.
 * @param email - Email address used to identify the user.
 * @param subject - Expected subject line of the delivered email.
 * @returns URL extracted from the matching delivered email.
 */
export async function waitForEmailUrl(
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

      const { Text: text } = (await messageResponse.json()) as {
        Text: string;
      };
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
 * @param response - HTTP response to inspect.
 * @returns Cookie name-value pairs returned by the response.
 */
export function collectSetCookies(response: request.Response) {
  return collectRawSetCookies(response).map((cookie) => cookie.split(';')[0]);
}

/**
 * Returns unmodified Set-Cookie header values.
 * @param response - HTTP response to inspect.
 * @returns Unmodified Set-Cookie header values.
 */
export function collectRawSetCookies(response: request.Response): string[] {
  const header = response.headers['set-cookie'];
  return header ? (Array.isArray(header) ? header : [header]) : [];
}

/**
 * Asserts that the GraphQL response completed without errors.
 * @param response - HTTP response to inspect.
 */
export function expectNoGraphQLErrors(response: request.Response) {
  expect(response.body.errors).toBeUndefined();
}

/**
 * Asserts that the GraphQL response contains an error.
 * @param response - HTTP response to inspect.
 */
export function expectGraphQLError(response: request.Response) {
  expect(response.body.errors).toEqual(expect.any(Array));
  expect(response.body.errors.length).toBeGreaterThan(0);
}

/**
 * Returns cookie request header assembled from the collected values.
 * @param cookies - Cookie values collected from HTTP responses.
 * @returns Cookie request header assembled from the collected values.
 */
export function toCookieHeader(cookies: string[]) {
  return cookies.map((cookie) => cookie.split(';')[0]).join('; ');
}

/**
 * Returns environment variables used to start the test server.
 * @returns Environment variables used to start the test server.
 */
export function createServerEnv() {
  const env = { ...process.env };
  for (const key of [
    'NODE_OPTIONS',
    'JEST_WORKER_ID',
    'TS_NODE_COMPILER_OPTIONS',
    'TS_NODE_PROJECT',
    'TS_JEST',
    'VITEST',
    'VITEST_POOL_ID',
    'VITEST_WORKER_ID',
    'SERVER_E2E_RUNTIME_MANIFEST',
    'SERVER_E2E_SUITE_COUNT',
  ]) {
    Reflect.deleteProperty(env, key);
  }
  return env;
}

/**
 * Returns unused local TCP port.
 * @returns Unused local TCP port.
 */
export async function getFreePort() {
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
 */
export async function waitForServer(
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
 * Stops the child process running the integration test server.
 * @param serverProcess - Child process running the test server.
 */
export async function stopServer(
  serverProcess: ChildProcessWithoutNullStreams,
) {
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
 * Creates a mock S3-compatible HTTP server for file storage tests.
 * @param imageFixtures - Map of stored file paths to binary buffers.
 * @param temporaryImageTokens - Map of staged upload paths to upload tokens.
 * @param blockedFileDeletes - Set of paths that should reject DELETE requests.
 * @param getStorageBaseUrl - Callback returning the bound storage origin URL.
 * @returns HTTP server instance implementing mock S3 operations.
 */
function createMockStorageServer(
  imageFixtures: Map<string, Buffer>,
  temporaryImageTokens: Map<string, string>,
  blockedFileDeletes: Set<string>,
  getStorageBaseUrl: () => string,
) {
  return createHttpServer((req, response) => {
    const url = new URL(req.url ?? '/', getStorageBaseUrl());
    if (req.method === 'POST' && url.searchParams.has('delete')) {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk: string) => {
        body += chunk;
      });
      req.on('end', () => {
        for (const [, key] of body.matchAll(/<Key>([^<]+)<\/Key>/g)) {
          imageFixtures.delete(`/example-uploads/${key}`);
        }
        response.writeHead(200, { 'content-type': 'application/xml' });
        response.end('<DeleteResult/>');
      });
      return;
    }
    if (req.method === 'DELETE') {
      if (blockedFileDeletes.has(url.pathname)) {
        response.writeHead(403, { 'content-type': 'application/xml' });
        response.end('<Error><Code>AccessDenied</Code></Error>');
        return;
      }
      imageFixtures.delete(url.pathname);
      response.writeHead(204).end();
      return;
    }
    const source = req.headers['x-amz-copy-source'];
    if (req.method === 'PUT' && typeof source === 'string') {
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
    if (req.method === 'HEAD') {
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
}

/**
 * Applies the integration test database migrations.
 * @param orm - MikroORM instance used for persistence.
 */
async function applyMigrations(orm: AdminOrm) {
  const migrationFiles = (
    await readdir(`${packageRoot}/src/database/migrations`)
  )
    .filter((file) => /^Migration.*\.ts$/.test(file))
    .sort();

  for (const file of migrationFiles) {
    const migrationModule = await import(
      pathToFileURL(`${packageRoot}/src/database/migrations/${file}`).href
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
 * @param databaseName - Isolated PostgreSQL database name.
 */
async function createDatabase(databaseName: string) {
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
 * @param databaseName - Isolated PostgreSQL database name.
 */
async function dropDatabase(databaseName: string) {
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
 * @param name - Name used to identify the database.
 * @returns Connection URL targeting the named database.
 */
function databaseUrlFor(name: string) {
  const url = new URL(adminDatabaseUrl);
  url.pathname = `/${name}`;

  return url.toString();
}

/**
 * Configures environment variables for the integration test server.
 * @param oldEnv - Snapshot map storing prior environment variable values.
 * @param databaseName - Isolated database and queue prefix name.
 * @param databaseUrl - Connection string for the isolated database.
 */
function setTestEnv(
  oldEnv: Map<string, string | undefined>,
  databaseName: string,
  databaseUrl: string,
) {
  const patch = {
    NODE_ENV: 'testing',
    DATABASE_URL: databaseUrl,
    REDIS_URL:
      process.env.SERVER_E2E_REDIS_URL ??
      process.env.REDIS_URL ??
      'redis://127.0.0.1:36379/0',
    QUEUE_PREFIX: databaseName,
    S3_BUCKET: 'example-uploads',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'example-test-key',
    S3_SECRET_ACCESS_KEY: 'example-test-secret',
    S3_ROOT_PATH: '',
    S3_FORCE_PATH_STYLE: 'true',
    S3_BUCKET_ENDPOINT: 'false',
    S3_INTERNAL_BUCKET_ENDPOINT: 'false',
    APP_URL: 'http://127.0.0.1',
    AUTH_URL: 'http://127.0.0.1',
    APP_SECRET: '1oAdy3zpD3S0t1AdAqPTlj4Hhkyx83pT2UlNGfS4P2c',
    AUTH_SECRET: 'R4vWrEDXeeor7VzGzQsdbQobOFtv2nRrlhOVTGpOteA',
    AUTH_GITHUB_ENABLED: 'true',
    AUTH_GITHUB_CLIENT_ID: 'github-client-id',
    AUTH_GITHUB_CLIENT_SECRET: 'github-client-secret',
    AUTH_OIDC_ENABLED: 'false',
    SMTP_URL: process.env.SERVER_E2E_SMTP_URL ?? 'smtp://127.0.0.1:31025',
  };
  for (const key of [...Object.keys(patch), ...extraResetEnvKeys]) {
    oldEnv.set(key, process.env[key]);
  }
  delete process.env.DB_URL;
  Object.assign(process.env, patch);
}

/**
 * Restores environment variables changed by the test.
 * @param oldEnv - Snapshot map storing prior environment variable values.
 */
function restoreEnv(oldEnv: Map<string, string | undefined>) {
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
 * Returns readable representation of the failure.
 * @param error - Failure value to inspect.
 * @returns Readable representation of the failure.
 */
function formatUnknownError(error: unknown) {
  return error instanceof Error
    ? (error.stack ?? error.message)
    : typeof error === 'string'
      ? error
      : (JSON.stringify(error) ?? 'unknown error');
}
