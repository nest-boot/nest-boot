import type { MikroORM } from "@mikro-orm/core";

import { PGLITE_OWNERSHIP } from "../database.constants.js";

/**
 * Tracks whether a `PgliteConnection` creates and owns its underlying `PGlite`
 * instance across object- or function-valued `driverOptions`.
 * @param orm - Initialized MikroORM instance.
 */
export function trackPgliteOwnership(orm: MikroORM): void {
  const connection = orm.em.getConnection() as unknown as {
    constructor: { name: string };
    createKyselyDialect?: (overrides?: unknown) => unknown;
  };
  if (
    connection.constructor.name !== "PgliteConnection" ||
    typeof connection.createKyselyDialect !== "function"
  ) {
    return;
  }

  PGLITE_OWNERSHIP.set(connection, false);
  const originalCreateDialect = connection.createKyselyDialect.bind(connection);
  connection.createKyselyDialect = (overrides?: unknown) => {
    const callerOwnsPglite =
      typeof overrides === "object" &&
      overrides !== null &&
      "pglite" in overrides &&
      overrides.pglite !== undefined;
    PGLITE_OWNERSHIP.set(connection, !callerOwnsPglite);
    return originalCreateDialect(overrides);
  };
}
