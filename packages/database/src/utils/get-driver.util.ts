import type { DatabaseDriverConstructor } from "../types/database-driver-constructor.type.js";

/**
 * Returns database driver selected by the URL protocol.
 * @param protocol - Database URL protocol used to select a driver.
 * @returns Database driver selected by the URL protocol.
 */
export async function getDriver(
  protocol: string,
): Promise<DatabaseDriverConstructor> {
  switch (protocol) {
    case "file:":
    case "memory:":
      return (await import("@mikro-orm/pglite")).PgliteDriver;
    case "postgres:":
    case "postgresql:":
      return (await import("@mikro-orm/postgresql")).PostgreSqlDriver;
    default:
      throw new TypeError(`Unsupported DATABASE_URL protocol: ${protocol}`);
  }
}
