import type {
  AbstractConnector as IoredisAbstractConnector,
  RedisOptions,
} from "ioredis";
import type {
  CommandExecutor,
  RedisServerState,
  VirtualConnection,
} from "js-redis-server/core";

import type { MemoryRedisConnectionOptions } from "../interfaces/memory-redis-connection-options.interface.js";
import type { MemoryRedisConnection } from "../types/memory-redis-connection.type.js";

const DEFAULT_DATABASE_COUNT = 16;
const SYNTHETIC_HOST = "127.0.0.1";
const SYNTHETIC_PORT = 6379;

type ConnectorStream = Awaited<ReturnType<IoredisAbstractConnector["connect"]>>;

type ConnectorClass = new (options: unknown) => IoredisAbstractConnector;

interface MemoryStoreEntry {
  readonly state: RedisServerState;
  readonly executor: CommandExecutor;
  readonly databaseCount: number;
  readonly connections: Set<VirtualConnection>;
  readonly Connector: ConnectorClass;
  refs: number;
  closed: boolean;
}

const namedStores = new Map<string, Promise<MemoryStoreEntry>>();
const scopedStores = new WeakMap<object, Promise<MemoryStoreEntry>>();

/**
 * Dynamically loads `js-redis-server/core` with an actionable error when absent.
 * @returns Loaded `js-redis-server/core` module namespace.
 */
async function loadJsRedisServerCore(): Promise<
  typeof import("js-redis-server/core")
> {
  try {
    return await import("js-redis-server/core");
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.includes("js-redis-server")
    ) {
      throw new Error(
        'In-memory Redis requires the optional "js-redis-server" peer dependency. Install it with: pnpm add -D js-redis-server',
        { cause: error },
      );
    }
    throw error;
  }
}

/**
 * Validates a positive safe integer database count.
 * @param databaseCount - Configured logical database count.
 * @returns Validated database count.
 * @throws {RangeError} When `databaseCount` is not a positive safe integer.
 */
function resolveDatabaseCount(databaseCount?: number): number {
  const count = databaseCount ?? DEFAULT_DATABASE_COUNT;
  if (!Number.isSafeInteger(count) || count < 1) {
    throw new RangeError(
      `Invalid in-memory Redis databaseCount: ${String(databaseCount)}. Expected a positive integer.`,
    );
  }
  return count;
}

/**
 * Validates a non-negative database index against `databaseCount`.
 * @param db - Requested database index.
 * @param databaseCount - Available databases on the target store.
 * @throws {RangeError} When `db` is out of bounds.
 */
function assertDatabaseIndex(
  db: number | undefined,
  databaseCount: number,
): void {
  if (db === undefined) {
    return;
  }
  if (!Number.isSafeInteger(db) || db < 0 || db >= databaseCount) {
    throw new RangeError(
      `Redis database index ${String(db)} is out of range (0..${String(databaseCount - 1)}).`,
    );
  }
}

/**
 * Builds an isolated in-memory Redis store and its socketless `ioredis` connector class.
 * @param databaseCount - Number of logical databases to allocate.
 * @returns Newly initialized store entry.
 */
async function buildMemoryStoreEntry(
  databaseCount: number,
): Promise<MemoryStoreEntry> {
  const [core, ioredis] = await Promise.all([
    loadJsRedisServerCore(),
    import("ioredis"),
  ]);
  const AbstractConnector =
    ioredis.AbstractConnector ??
    (
      ioredis as unknown as {
        default?: { AbstractConnector?: typeof IoredisAbstractConnector };
      }
    ).default?.AbstractConnector;
  if (typeof AbstractConnector !== "function") {
    throw new TypeError(
      'Unable to resolve "AbstractConnector" from "ioredis" for in-memory Redis connections.',
    );
  }

  const state = new core.RedisServerState({ databaseCount });
  const executor = core.createRedisCommandExecutor();
  const connections = new Set<VirtualConnection>();

  const entry: MemoryStoreEntry = {
    state,
    executor,
    databaseCount,
    connections,
    Connector: class InMemoryRedisConnector extends AbstractConnector {
      constructor(options: unknown) {
        const disconnectTimeout =
          typeof options === "object" &&
          options !== null &&
          "disconnectTimeout" in options &&
          typeof options.disconnectTimeout === "number"
            ? options.disconnectTimeout
            : 0;
        super(disconnectTimeout);
      }

      override connect(): Promise<ConnectorStream> {
        if (entry.closed) {
          return Promise.reject(
            new Error("In-memory Redis instance has been closed."),
          );
        }
        this.connecting = true;
        const connection = core.createVirtualConnection({
          state: entry.state,
          executor: entry.executor,
          remoteAddress: SYNTHETIC_HOST,
          remotePort: SYNTHETIC_PORT,
        });
        entry.connections.add(connection);
        void connection.done.finally(() => {
          entry.connections.delete(connection);
        });
        const stream = connection.clientSocket as unknown as ConnectorStream;
        this.stream = stream;
        return Promise.resolve(stream);
      }
    },
    refs: 0,
    closed: false,
  };

  return entry;
}

/**
 * Disposes all open virtual sockets and the WASM Lua runtime of a store entry.
 * @param entry - Store entry whose reference count reached zero.
 */
async function disposeMemoryStoreEntry(entry: MemoryStoreEntry): Promise<void> {
  if (entry.closed) {
    return;
  }
  entry.closed = true;
  const active = [...entry.connections];
  entry.connections.clear();
  for (const connection of active) {
    connection.close();
  }
  await Promise.allSettled(active.map((connection) => connection.done));
  entry.state.close();
}

/**
 * Creates socketless `RedisOptions` backed by an in-process `js-redis-server` instance.
 *
 * - Providing `name` shares the instance across all callers using the same name in the process.
 * - Omitting `name` while providing `scope` shares an unnamed instance within that container scope.
 * - Omitting both creates a dedicated isolated instance.
 * @param options - Sharing, database selection, and capacity options.
 * @returns Socketless `RedisOptions` with a non-enumerable `close()` release handle.
 */
export async function createMemoryRedisConnection(
  options: MemoryRedisConnectionOptions = {},
): Promise<MemoryRedisConnection> {
  const requestedDatabaseCount = resolveDatabaseCount(options.databaseCount);
  const trimmedName = options.name?.trim();
  const name =
    trimmedName !== undefined && trimmedName !== "" ? trimmedName : undefined;
  const scope = name === undefined ? options.scope : undefined;

  let entryPromise: Promise<MemoryStoreEntry> | undefined;
  if (name !== undefined) {
    entryPromise = namedStores.get(name);
    if (!entryPromise) {
      const created = buildMemoryStoreEntry(requestedDatabaseCount);
      entryPromise = created;
      namedStores.set(name, created);
      void created.catch(() => {
        if (namedStores.get(name) === created) {
          namedStores.delete(name);
        }
      });
    }
  } else if (scope !== undefined) {
    entryPromise = scopedStores.get(scope);
    if (!entryPromise) {
      const created = buildMemoryStoreEntry(requestedDatabaseCount);
      entryPromise = created;
      scopedStores.set(scope, created);
      void created.catch(() => {
        if (scopedStores.get(scope) === created) {
          scopedStores.delete(scope);
        }
      });
    }
  } else {
    entryPromise = buildMemoryStoreEntry(requestedDatabaseCount);
  }

  const entry = await entryPromise;
  try {
    assertDatabaseIndex(options.db, entry.databaseCount);
  } catch (error) {
    if (entry.refs === 0) {
      if (name !== undefined && namedStores.get(name) === entryPromise) {
        namedStores.delete(name);
      } else if (
        scope !== undefined &&
        scopedStores.get(scope) === entryPromise
      ) {
        scopedStores.delete(scope);
      }
      await disposeMemoryStoreEntry(entry);
    }
    throw error;
  }

  entry.refs += 1;
  let released = false;

  const close = async (): Promise<void> => {
    if (released) {
      return;
    }
    released = true;
    entry.refs -= 1;
    if (entry.refs > 0) {
      return;
    }
    if (name !== undefined && namedStores.get(name) === entryPromise) {
      namedStores.delete(name);
    } else if (
      scope !== undefined &&
      scopedStores.get(scope) === entryPromise
    ) {
      scopedStores.delete(scope);
    }
    await disposeMemoryStoreEntry(entry);
  };

  const connection: RedisOptions = {
    Connector: entry.Connector,
    retryStrategy: () => null,
    ...(options.db !== undefined ? { db: options.db } : {}),
  };

  Object.defineProperty(connection, "close", {
    value: close,
    enumerable: false,
    configurable: true,
  });

  return connection as MemoryRedisConnection;
}
