import type { MikroORM } from "@mikro-orm/core";

import { closeDatabaseConnection } from "./close-database-connection.util.js";
import { trackPgliteOwnership } from "./track-pglite-ownership.util.js";

describe("closeDatabaseConnection", () => {
  it("closes unqueried ORM-owned PGlite clients after orm.close()", async () => {
    const client = {
      waitReady: Promise.resolve(),
      closed: false,
      close: vi.fn(async () => {
        await Promise.resolve();
        client.closed = true;
      }),
    };
    class PgliteConnection {
      connected = true;
      getNativeClient = vi.fn(() => Promise.resolve(client));
    }
    const connection = new PgliteConnection();
    const orm = {
      em: { getConnection: () => connection },
      config: { get: vi.fn(() => undefined) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;

    await closeDatabaseConnection(orm);

    expect(connection.getNativeClient).toHaveBeenCalledOnce();
    expect(orm.close).toHaveBeenCalledOnce();
    expect(client.close).toHaveBeenCalledOnce();
  });

  it("does not close or await waitReady on caller-owned PGlite clients from object or factory driverOptions", async () => {
    const neverReady = new Promise<void>(() => undefined);
    const userClient = {
      waitReady: neverReady,
      closed: false,
      close: vi.fn(() => Promise.resolve()),
    };
    class PgliteConnection {
      connected = true;
      getNativeClient = vi.fn(() => Promise.resolve(userClient));
      createKyselyDialect = vi.fn((overrides?: unknown) => overrides);
    }
    const directConnection = new PgliteConnection();
    const userOrm = {
      em: { getConnection: () => directConnection },
      config: { get: vi.fn(() => ({ pglite: userClient })) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;

    await closeDatabaseConnection(userOrm);
    expect(directConnection.getNativeClient).not.toHaveBeenCalled();
    expect(userClient.close).not.toHaveBeenCalled();

    const factoryConnection = new PgliteConnection();
    const factoryOrm = {
      em: { getConnection: () => factoryConnection },
      config: { get: vi.fn(() => () => ({ pglite: userClient })) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;
    trackPgliteOwnership(factoryOrm);
    factoryConnection.createKyselyDialect({ pglite: userClient });

    await closeDatabaseConnection(factoryOrm);
    expect(factoryConnection.getNativeClient).not.toHaveBeenCalled();
    expect(userClient.close).not.toHaveBeenCalled();

    const ownedFactoryClient = {
      waitReady: Promise.resolve(),
      closed: false,
      close: vi.fn(async () => {
        await Promise.resolve();
        ownedFactoryClient.closed = true;
      }),
    };
    class OwnedFactoryPgliteConnection {
      connected = true;
      getNativeClient = vi.fn(() => Promise.resolve(ownedFactoryClient));
      createKyselyDialect = vi.fn((overrides?: unknown) => overrides);
    }
    Object.defineProperty(OwnedFactoryPgliteConnection, "name", {
      value: "PgliteConnection",
    });
    const ownedFactoryConnection = new OwnedFactoryPgliteConnection();
    const ownedFactoryOrm = {
      em: { getConnection: () => ownedFactoryConnection },
      config: { get: vi.fn(() => () => ({ dataDir: "memory://" })) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;
    trackPgliteOwnership(ownedFactoryOrm);
    ownedFactoryConnection.createKyselyDialect({ dataDir: "memory://" });

    await closeDatabaseConnection(ownedFactoryOrm);
    expect(ownedFactoryConnection.getNativeClient).toHaveBeenCalledOnce();
    expect(ownedFactoryClient.close).toHaveBeenCalledOnce();

    const closedClient = {
      waitReady: Promise.resolve(),
      closed: true,
      close: vi.fn(() => Promise.resolve()),
    };
    class ClosedPgliteConnection {
      connected = true;
      getNativeClient = vi.fn(() => Promise.resolve(closedClient));
    }
    Object.defineProperty(ClosedPgliteConnection, "name", {
      value: "PgliteConnection",
    });
    const closedOrm = {
      em: { getConnection: () => new ClosedPgliteConnection() },
      config: { get: vi.fn(() => undefined) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;

    await closeDatabaseConnection(closedOrm);
    expect(closedClient.close).not.toHaveBeenCalled();
  });

  it("skips getNativeClient for disconnected PGlite or non-PGlite connections", async () => {
    class PgliteConnection {
      connected = false;
      getNativeClient = vi.fn();
    }
    const disconnectedConnection = new PgliteConnection();
    const disconnectedOrm = {
      em: { getConnection: () => disconnectedConnection },
      config: { get: vi.fn(() => undefined) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;

    await closeDatabaseConnection(disconnectedOrm);
    expect(disconnectedConnection.getNativeClient).not.toHaveBeenCalled();
    expect(disconnectedOrm.close).toHaveBeenCalledOnce();
  });
});
