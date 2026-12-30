import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import net from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createDatabase,
  databaseName,
  databaseUrl,
  dropDatabase,
  withPgClient,
} from "./e2e-database.ts";
import type { ChildProcess } from "node:child_process";

const currentDir = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(currentDir, "../../../..");
const port = process.env.PORT ?? "3100";
const portNumber = Number(port);
const appUrl = process.env.APP_URL ?? "http://127.0.0.1:3100";
const authUrl = process.env.AUTH_URL ?? `http://127.0.0.1:${port}`;
const administratorEmail =
  process.env.E2E_ADMIN_EMAIL ?? "e2e-administrator@example.com";
const administratorPassword =
  process.env.E2E_ADMIN_PASSWORD ?? "e2e-administrator-password";
const appSecret = randomBytes(32).toString("base64url");
const authSecret = randomBytes(32).toString("base64url");
let migrationProcess: ChildProcess | undefined;
let closeStorage: (() => Promise<void>) | undefined;
let fileWorker: ChildProcess | undefined;
let serverProcess: ChildProcess | undefined;
let shuttingDown = false;

process.on("SIGINT", () => {
  void cleanup(0);
});
process.on("SIGTERM", () => {
  void cleanup(0);
});

function createServerEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };

  delete env.DB_URL;
  delete env.QUEUE_DATABASE_URL;
  delete env.NODE_OPTIONS;
  delete env.VITEST_WORKER_ID;

  env.NODE_ENV = "testing";
  env.QUEUE_PREFIX = databaseName;
  env.SCHEDULE_QUEUE_PREFIX = databaseName;
  env.S3_BUCKET ??= "default";
  env.S3_REGION ??= "us-east-1";
  env.DATABASE_URL = databaseUrl;
  env.MIKRO_ORM_MIGRATIONS_SNAPSHOT_ON_MIGRATE = "false";
  env.REDIS_URL =
    process.env.SERVER_E2E_REDIS_URL ??
    process.env.REDIS_URL ??
    "redis://127.0.0.1:36379/0";
  env.APP_URL = appUrl;
  env.AUTH_URL = authUrl;
  env.APP_SECRET = appSecret;
  env.AUTH_SECRET = authSecret;
  env.AUTH_EMAIL_REQUIRE_VERIFICATION = "true";
  env.AUTH_GITHUB_ENABLED = "true";
  env.AUTH_GITHUB_CLIENT_ID = "github-client-id";
  env.AUTH_GITHUB_CLIENT_SECRET = "github-client-secret";
  env.AUTH_OIDC_ENABLED = "false";
  env.SMTP_URL = process.env.SERVER_E2E_SMTP_URL ?? "smtp://127.0.0.1:31025";
  env.SMTP_FROM = "Nest Boot Example <no-reply@example.com>";
  env.PORT = port;

  return env;
}

function probeTcpPort(targetPort: number, host: string): Promise<boolean> {
  return new Promise((resolveProbe) => {
    const socket = net.connect(targetPort, host);
    let done = false;
    const finish = (occupied: boolean) => {
      if (done) {
        return;
      }
      done = true;
      socket.destroy();
      resolveProbe(occupied);
    };
    socket.setTimeout(1_000, () => finish(false));
    socket.once("error", () => finish(false));
    socket.once("connect", () => finish(true));
  });
}

async function assertBackendPortAvailable(): Promise<void> {
  if (!Number.isInteger(portNumber) || portNumber <= 0 || portNumber > 65_535) {
    throw new Error(`Invalid E2E backend port: ${port}`);
  }

  const results = await Promise.all(
    ["127.0.0.1", "::1"].map((host) => probeTcpPort(portNumber, host)),
  );
  if (results.some(Boolean)) {
    throw new Error(
      `Local port ${port} is already in use; stop the existing process before running E2E tests.`,
    );
  }
}

async function runMigrations(serverEnv: NodeJS.ProcessEnv): Promise<void> {
  await new Promise<void>((resolveMigration, rejectMigration) => {
    const child = spawn(
      process.execPath,
      ["dist/cli.js", "database", "migration", "up"],
      {
        cwd: serverRoot,
        env: serverEnv,
        stdio: ["ignore", "inherit", "inherit"],
      },
    );
    migrationProcess = child;

    child.once("error", (error) => {
      migrationProcess = undefined;
      rejectMigration(error);
    });
    child.once("exit", (code, signal) => {
      migrationProcess = undefined;
      if (code === 0) {
        resolveMigration();
        return;
      }
      rejectMigration(
        new Error(`E2E database migration failed: ${signal ?? code}`),
      );
    });
  });
}

function assertServerAlive(): void {
  if (
    !serverProcess ||
    serverProcess.exitCode !== null ||
    serverProcess.signalCode !== null
  ) {
    throw new Error("Server exited before becoming ready");
  }
}

async function waitForServer(): Promise<void> {
  const timeoutAt = Date.now() + 30_000;
  let lastError: unknown;

  while (Date.now() < timeoutAt && !shuttingDown) {
    assertServerAlive();
    try {
      const response = await fetch(`${authUrl}/api/auth/ok`, {
        signal: AbortSignal.timeout(2_000),
      });
      assertServerAlive();
      if (response.ok) {
        return;
      }
    } catch (error) {
      lastError = error;
    }

    assertServerAlive();
    await new Promise((resolveRetry) => setTimeout(resolveRetry, 250));
  }

  throw new Error(`Server did not become ready: ${String(lastError)}`);
}

async function seedAuthFixtures(): Promise<void> {
  assertServerAlive();
  const response = await fetch(`${authUrl}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: appUrl,
    },
    body: JSON.stringify({
      email: administratorEmail,
      name: "E2E Administrator",
      password: administratorPassword,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(
      `Could not create the E2E administrator: ${response.status} ${await response.text()}`,
    );
  }

  await withPgClient(
    databaseUrl,
    async (client) => {
      await client.query(`
        insert into oauth_client (id, client_id, redirect_uris, token_endpoint_auth_method, application_type, grant_types, response_types, require_pkce)
        values (gen_random_uuid(), 'e2e-client', array['http://127.0.0.1:9876/callback'], 'none', 'native', array['authorization_code','refresh_token'], array['code'], true)
      `);
      await client.query(
        "insert into oauth_client_resource (id, client_id, resource_id) values (gen_random_uuid(), 'e2e-client', $1)",
        [new URL("/mcp", appUrl).href],
      );
      await client.query(
        `update "user" set roles = array['admin'], email_verified = true where email = $1`,
        [administratorEmail],
      );
      const { rows } = await client.query<{
        email_verified: boolean;
        roles: Array<string> | null;
      }>(`select email_verified, roles from "user" where email = $1`, [
        administratorEmail,
      ]);
      const administrator = rows[0];
      if (
        !administrator?.email_verified ||
        !administrator.roles?.includes("admin")
      ) {
        throw new Error("Could not promote the E2E administrator");
      }
    },
    { deadlineMs: 15_000 },
  );
}

async function stopChildProcess(
  child: ChildProcess | undefined,
): Promise<void> {
  if (
    !child ||
    child.pid === undefined ||
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }

  await new Promise<void>((resolveExit) => {
    const timer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
      }
    }, 5_000);
    timer.unref();

    child.once("exit", () => {
      clearTimeout(timer);
      resolveExit();
    });
    child.kill("SIGTERM");
  });
}

async function cleanup(exitCode: number): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  for (const child of [migrationProcess, serverProcess, fileWorker]) {
    await stopChildProcess(child);
  }

  await closeStorage?.().catch((error: unknown) => console.error(error));
  await dropDatabase().catch((error: unknown) => {
    console.error(error);
  });
  process.exit(exitCode);
}

async function start(): Promise<void> {
  await assertBackendPortAvailable();
  if (shuttingDown) {
    return;
  }

  const serverEnv = createServerEnv();
  await createDatabase();
  if (shuttingDown) {
    return;
  }

  // The API and file worker run in separate processes. They must share one
  // bucket, so start Fauxqs here instead of letting each FileModule own one.
  if (
    !serverEnv.S3_ENDPOINT_URL &&
    !serverEnv.S3_INTERNAL_ENDPOINT_URL &&
    !serverEnv.AWS_ENDPOINT_URL_S3 &&
    !serverEnv.AWS_ENDPOINT_URL
  ) {
    const { buildApp } = await import("fauxqs");
    const storage = buildApp({ logger: false });
    closeStorage = async () => {
      await storage.close();
    };
    serverEnv.S3_ENDPOINT_URL = await storage.listen({
      host: "127.0.0.1",
      port: 0,
    });
    serverEnv.S3_FORCE_PATH_STYLE = "true";
    serverEnv.S3_ACCESS_KEY_ID = "testing";
    serverEnv.S3_SECRET_ACCESS_KEY = "testing";
    const bucket = await storage.inject({
      method: "PUT",
      url: "/" + encodeURIComponent(serverEnv.S3_BUCKET ?? "default"),
    });
    if (bucket.statusCode !== 200) {
      throw new Error("Cannot create the Playwright file bucket");
    }
  }

  await runMigrations(serverEnv);
  if (shuttingDown) {
    return;
  }

  fileWorker = spawn(
    process.execPath,
    [
      "dist/cli.js",
      "queue",
      "start",
      "--queue",
      "file",
      "--queue",
      "bulk",
      "--queue",
      "job",
    ],
    {
      cwd: serverRoot,
      env: serverEnv,
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  fileWorker.once("exit", () => {
    if (!shuttingDown) void cleanup(1);
  });

  const serverReadyForExit = new Promise<never>((_, rejectServer) => {
    const preload = new URL("./mock-cimd.ts", import.meta.url);
    const child = spawn(
      process.execPath,
      ["--import", preload.href, "dist/server/server.js"],
      {
        cwd: serverRoot,
        env: serverEnv,
        stdio: ["ignore", "inherit", "inherit"],
      },
    );
    serverProcess = child;

    child.once("error", (error) => {
      rejectServer(error);
      if (!shuttingDown) {
        console.error("E2E server process error:", error);
        void cleanup(1);
      }
    });
    child.once("exit", (code, signal) => {
      rejectServer(
        new Error(`E2E server exited unexpectedly: ${signal ?? code}`),
      );
      if (!shuttingDown) {
        console.error(`E2E server exited unexpectedly: ${signal ?? code}`);
        void cleanup(1);
      }
    });
  });
  serverReadyForExit.catch(() => undefined);

  await Promise.race([waitForServer(), serverReadyForExit]);
  if (shuttingDown) {
    return;
  }

  await Promise.race([seedAuthFixtures(), serverReadyForExit]);
  if (shuttingDown) {
    return;
  }

  process.stdout.write(
    `Example E2E backend ready ${databaseName} ${authUrl}\n`,
  );
}

start().catch(async (error: unknown) => {
  if (!shuttingDown) {
    console.error(error);
    await cleanup(1);
  }
});
