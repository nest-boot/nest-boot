import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { Client } from 'pg';
import type { TestProject } from 'vitest/node';

const execFileAsync = promisify(execFile);
const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const adminDatabaseUrl =
  process.env.SERVER_E2E_DATABASE_URL ??
  'postgresql://postgres:secret@localhost:35432/postgres';

interface E2eRuntimeManifest {
  databaseName?: string;
  pid?: number;
}

let runtimeManifestPath: string | undefined;

/**
 * Checks whether a local process ID is still alive.
 * @param pid - Operating system process identifier.
 * @returns True when the process still exists.
 */
function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Terminates a background child server started by the shared e2e fixture.
 * @param pid - Process identifier recorded in the runtime manifest.
 */
async function stopServerPid(pid: number): Promise<void> {
  if (!isProcessAlive(pid)) {
    return;
  }
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    return;
  }
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline && isProcessAlive(pid)) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (isProcessAlive(pid)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // Process exited between the liveness check and SIGKILL.
    }
  }
}

/**
 * Drops the temporary PostgreSQL database created by the shared e2e fixture.
 * @param databaseName - Temporary database identifier recorded in the runtime manifest.
 */
async function dropSharedDatabase(databaseName: string): Promise<void> {
  if (!/^[a-z0-9_]+$/i.test(databaseName)) {
    return;
  }
  const client = new Client({ connectionString: adminDatabaseUrl });
  await client.connect();
  try {
    await client.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [databaseName],
    );
    await client.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
  } finally {
    await client.end();
  }
}

/**
 * Prepares the shared runtime manifest path, records the scheduled e2e suite count, and builds the example server once before e2e suites run.
 * @param project - Active Vitest `server-e2e` project context.
 */
export async function setup(project: TestProject): Promise<void> {
  runtimeManifestPath = join(
    tmpdir(),
    `nest-boot-server-e2e-${process.pid}-${randomUUID()}.json`,
  );
  const expectedSuites = project.vitest.state
    .getPaths()
    .filter((filepath) => project.matchesTestGlob(filepath)).length;
  process.env.SERVER_E2E_RUNTIME_MANIFEST = runtimeManifestPath;
  process.env.SERVER_E2E_SUITE_COUNT = String(expectedSuites);

  if (['1', 'true'].includes(process.env.E2E_SKIP_BUILD ?? '')) {
    return;
  }

  await execFileAsync('pnpm', ['build'], {
    cwd: packageRoot,
    env: process.env,
  });

  process.env.E2E_SKIP_BUILD = '1';
}

/**
 * Stops the shared example server child process and drops its temporary PostgreSQL database after all e2e suites complete.
 */
export async function teardown(): Promise<void> {
  const manifestPath =
    runtimeManifestPath ?? process.env.SERVER_E2E_RUNTIME_MANIFEST;
  if (!manifestPath) {
    return;
  }

  try {
    let raw: string;
    try {
      raw = await readFile(manifestPath, 'utf8');
    } catch {
      return;
    }

    const manifest = JSON.parse(raw) as E2eRuntimeManifest;
    if (typeof manifest.pid === 'number') {
      await stopServerPid(manifest.pid);
    }
    if (typeof manifest.databaseName === 'string') {
      await dropSharedDatabase(manifest.databaseName);
    }
  } finally {
    await rm(manifestPath, { force: true });
  }
}
