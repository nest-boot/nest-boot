import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { createServer } from 'node:net';

import {
  EntitySchema,
  MikroORM,
  PostgreSqlDriver,
} from '@mikro-orm/postgresql';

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
const extraResetEnvKeys = [
  'DB_URL',
  'S3_ENDPOINT_URL',
  'S3_INTERNAL_ENDPOINT_URL',
  'PORT',
  'AUTH_OIDC_CLIENT_ID',
  'AUTH_OIDC_CLIENT_SECRET',
  'AUTH_OIDC_DISCOVERY_URL',
] as const;

/**
 * Returns environment variables used to start the test server.
 * @returns Environment variables used to start the test server.
 */
export function createServerEnv() {
  const env = { ...process.env };
  for (const key of [
    'NODE_OPTIONS',
    'JEST_WORKER_ID',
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
 * Creates the isolated integration test database.
 * @param databaseName - Isolated PostgreSQL database name.
 */
export async function createDatabase(databaseName: string) {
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
export async function dropDatabase(databaseName: string) {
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
export function adminOrm(clientUrl: string) {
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
export function databaseUrlFor(name: string) {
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
export function setTestEnv(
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
    SCHEDULE_QUEUE_PREFIX: databaseName,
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
    AUTH_EMAIL_ENABLED: 'true',
    AUTH_GOOGLE_ENABLED: 'true',
    AUTH_GOOGLE_CLIENT_ID: 'google-client-id',
    AUTH_GOOGLE_CLIENT_SECRET: 'google-client-secret',
    AUTH_FACEBOOK_ENABLED: 'true',
    AUTH_FACEBOOK_CLIENT_ID: 'facebook-client-id',
    AUTH_FACEBOOK_CLIENT_SECRET: 'facebook-client-secret',
    AUTH_GITLAB_ENABLED: 'true',
    AUTH_GITLAB_CLIENT_ID: 'gitlab-client-id',
    AUTH_GITLAB_CLIENT_SECRET: 'gitlab-client-secret',
    AUTH_GITLAB_ISSUER: 'https://gitlab.example.org',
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
export function restoreEnv(oldEnv: Map<string, string | undefined>) {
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
