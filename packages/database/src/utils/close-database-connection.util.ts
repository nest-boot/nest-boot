import type { MikroORM } from "@mikro-orm/core";

/**
 * Closes the MikroORM connection and releases unqueried PGlite instances.
 * @param orm - MikroORM instance owned by the module.
 */
export async function closeDatabaseConnection(orm: MikroORM): Promise<void> {
  const connection = orm.em.getConnection() as unknown as {
    connected?: boolean;
    getNativeClient?: () => Promise<unknown>;
  };
  let ownedPgliteClient:
    | {
        waitReady?: Promise<unknown>;
        closed?: boolean;
        close?: () => Promise<void>;
      }
    | undefined;

  if (
    connection.constructor.name === "PgliteConnection" &&
    connection.connected
  ) {
    const driverOptions = orm.config.get("driverOptions") as unknown;
    const userOwnsPglite =
      typeof driverOptions === "object" &&
      driverOptions !== null &&
      "pglite" in driverOptions &&
      driverOptions.pglite !== undefined;

    try {
      const client = (await connection.getNativeClient?.()) as
        | typeof ownedPgliteClient
        | undefined;
      await client?.waitReady;
      if (!userOwnsPglite) {
        ownedPgliteClient = client;
      }
    } catch {
      // Ignore startup initialization errors so shutdown cleanup still proceeds.
    }
  }

  await orm.close();

  if (ownedPgliteClient && !ownedPgliteClient.closed) {
    await ownedPgliteClient.close?.();
  }
}
