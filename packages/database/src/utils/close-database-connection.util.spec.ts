import type { MikroORM } from "@mikro-orm/core";

import { closeDatabaseConnection } from "./close-database-connection.util.js";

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

  it("does not close PGlite clients supplied via driverOptions.pglite or already closed by Kysely", async () => {
    const userClient = {
      waitReady: Promise.resolve(),
      closed: false,
      close: vi.fn(() => Promise.resolve()),
    };
    class PgliteConnection {
      connected = true;
      getNativeClient = vi.fn(() => Promise.resolve(userClient));
    }
    const userOrm = {
      em: { getConnection: () => new PgliteConnection() },
      config: { get: vi.fn(() => ({ pglite: userClient })) },
      close: vi.fn(() => Promise.resolve()),
    } as unknown as MikroORM;

    await closeDatabaseConnection(userOrm);
    expect(userClient.close).not.toHaveBeenCalled();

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
