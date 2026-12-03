import type { MikroORM } from "@mikro-orm/core";

import { PGLITE_OWNERSHIP } from "../database.constants.js";

/**
 * Closes the MikroORM connection and releases unqueried ORM-owned PGlite instances.
 * @param orm - MikroORM instance owned by the module.
 */
export async function closeDatabaseConnection(orm: MikroORM): Promise<void> {
  const connection = orm.em.getConnection() as unknown as {
    connected?: boolean;
    options?: { driverOptions?: unknown };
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
    const trackedOwnership = PGLITE_OWNERSHIP.get(connection);
    let ormOwnsPglite: boolean;
    if (trackedOwnership !== undefined) {
      ormOwnsPglite = trackedOwnership;
    } else {
      const driverOptions =
        connection.options?.driverOptions ?? orm.config.get("driverOptions");
      const callerSupplied =
        typeof driverOptions === "function" ||
        (typeof driverOptions === "object" &&
          driverOptions !== null &&
          (("pglite" in driverOptions && driverOptions.pglite !== undefined) ||
            "createDriver" in driverOptions ||
            "destroy" in driverOptions));
      ormOwnsPglite = !callerSupplied;
    }

    if (ormOwnsPglite) {
      try {
        ownedPgliteClient = (await connection.getNativeClient?.()) as
          | typeof ownedPgliteClient
          | undefined;
        await ownedPgliteClient?.waitReady;
      } catch {
        // Ignore startup initialization errors so shutdown cleanup still proceeds.
      }
    }
  }

  await orm.close();

  if (ownedPgliteClient && !ownedPgliteClient.closed) {
    await ownedPgliteClient.close?.();
  }
}
