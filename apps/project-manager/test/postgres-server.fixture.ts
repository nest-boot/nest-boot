import {
  type ChildProcessWithoutNullStreams,
  execFile,
  spawn,
} from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { Agent } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { QueueManager } from '@nest-boot/queue';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';

import { startAgentModel } from './agent-model.fixture.js';
import { createFileStorage } from './file-storage.fixture.js';
import {
  adminOrm,
  createDatabase,
  createServerEnv,
  databaseUrlFor,
  dropDatabase,
  getFreePort,
  restoreEnv,
  setTestEnv,
  stopServer,
  waitForServer,
} from './server-runtime.fixture.js';

const mailpitUrl =
  process.env.SERVER_E2E_MAILPIT_URL ?? 'http://127.0.0.1:38025';
const packageRoot = fileURLToPath(new URL('..', import.meta.url));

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

interface MailpitMessagesResponse {
  messages: { ID: string; Subject: string; To: { Address: string }[] }[];
}

/** Shared server, database, storage, and GraphQL context for an e2e suite. */
export type PostgresE2eContext = ReturnType<typeof createPostgresE2eContext>;

const sharedDatabaseName = `nest_boot_e2e_${process.pid}_${randomUUID().slice(0, 8)}`;
const sharedDatabaseUrl = databaseUrlFor(sharedDatabaseName);
const sharedOldEnv = new Map<string, string | undefined>();
const sharedBlockedFileDeletes = new Set<string>();
const sharedState = {
  migrationOrm: undefined as unknown as AdminOrm,
  baseUrl: '',
  storageBaseUrl: '',
  serverOutput: '',
  agentModel: undefined as unknown as Awaited<
    ReturnType<typeof startAgentModel>
  >,
};
let sharedFileStorage: ReturnType<typeof createFileStorage> | undefined;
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
 * Lazily boots the shared PostgreSQL database, migrations, embedded Fauxqs server, mock LLM server, and `dist/server/server.js` process once per worker.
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
      await promisify(execFile)(
        process.execPath,
        ['dist/cli.js', 'database', 'migration', 'up'],
        { cwd: packageRoot, env: createServerEnv(), timeout: 60_000 },
      );

      const port = await getFreePort();
      process.env.PORT = String(port);
      sharedState.baseUrl = `http://127.0.0.1:${port}`;
      process.env.AUTH_URL = sharedState.baseUrl;
      sharedState.agentModel = await startAgentModel();
      sharedState.agentModel.server.unref();

      const fileStorage = createFileStorage(sharedBlockedFileDeletes);
      sharedFileStorage = fileStorage;
      sharedState.storageBaseUrl = await fileStorage.listen({
        port: 0,
        host: '127.0.0.1',
      });
      fileStorage.server.unref();
      const bucket = await fileStorage.inject({
        method: 'PUT',
        url: '/example-uploads',
      });
      if (bucket.statusCode !== 200) {
        throw new Error('Could not initialize the example file bucket');
      }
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
            ANTHROPIC_BASE_URL: sharedState.agentModel.url,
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
      sharedState.agentModel?.server.close();
      await sharedFileStorage?.close();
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
    sharedState.agentModel?.server.close();
    await sharedFileStorage?.close();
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
 * Registers shared PostgreSQL, Fauxqs, and child-server startup hooks plus per-test loopback IP isolation for an e2e spec file.
 * @returns Context exposing live server state, file storage checks, GraphQL helper, and queue worker runners.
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
    // Linux routes all of 127/8 to loopback. On macOS only 127.0.0.1 is
    // available without adding privileged loopback aliases.
    graphqlAgent = new Agent({
      localAddress:
        process.platform === 'darwin'
          ? '127.0.0.1'
          : `127.0.${Math.floor(sharedClientIndex / 254)}.${(sharedClientIndex % 254) + 1}`,
    });
    sharedClientIndex++;
  });

  afterEach(async () => {
    graphqlAgent?.destroy();
    await retentionWorker?.close();
    retentionWorker = undefined;
  });

  /**
   * Starts queue consumers for this test database.
   * @param queues - Queue names to consume.
   * @returns The worker application context.
   */
  async function startWorker(queues = ['schedule', 'file']) {
    if (!retentionWorker) {
      const { AppModule } = await import('../src/app/app.module.js');
      retentionWorker = await NestFactory.createApplicationContext(AppModule, {
        logger: false,
        abortOnError: false,
      });
      await retentionWorker.get(QueueManager).start(queues);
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

  return Object.assign(sharedState, {
    databaseName: sharedDatabaseName,
    databaseUrl: sharedDatabaseUrl,
    fileExists: async (path: string) => {
      const result = await fetch(sharedState.storageBaseUrl + path, {
        method: 'HEAD',
      });
      if (result.status !== 404 && !result.ok) {
        throw new Error(`File check failed with HTTP ${result.status}`);
      }
      return result.ok;
    },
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
