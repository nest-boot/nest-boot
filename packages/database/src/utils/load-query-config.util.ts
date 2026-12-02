import type { HostConfig } from "../interfaces/host-config.interface.js";
import { loadPostgreSqlTlsFiles } from "./load-postgre-sql-tls-files.util.js";

/**
 * Returns schema and driver options derived from URL query parameters.
 * @param url - URL whose configuration is being inspected.
 * @returns Schema and driver options derived from URL query parameters.
 */
export async function loadQueryConfig(
  url: URL,
): Promise<Pick<HostConfig, "driverOptions" | "schema">> {
  const connection: Record<string, unknown> = Object.fromEntries(
    url.searchParams,
  );

  const schema = url.searchParams.get("schema") ?? undefined;

  delete connection.schema;

  if (connection.ssl !== undefined) {
    throw new TypeError("Unsupported PostgreSQL DATABASE_URL parameter: ssl");
  }

  if (connection.uselibpqcompat !== undefined) {
    throw new TypeError(
      "Unsupported PostgreSQL DATABASE_URL parameter: uselibpqcompat",
    );
  }

  const sslMode = connection.sslmode;

  delete connection.uselibpqcompat;
  delete connection.sslmode;

  if (sslMode === "disable") {
    delete connection.sslrootcert;
    delete connection.sslcert;
    delete connection.sslkey;
    connection.ssl = false;
  } else if (sslMode === "allow" || sslMode === "prefer") {
    throw new TypeError(`Unsupported PostgreSQL sslmode: ${sslMode}`);
  } else {
    const tls = await loadPostgreSqlTlsFiles(connection);

    if (tls) {
      connection.ssl = tls;
    }

    switch (sslMode) {
      case "require":
        connection.ssl = tls?.ca
          ? { ...tls, checkServerIdentity: () => undefined }
          : { ...tls, rejectUnauthorized: false };
        break;
      case "verify-ca":
        if (!tls?.ca) {
          throw new TypeError(
            "PostgreSQL sslmode=verify-ca requires sslrootcert",
          );
        }
        connection.ssl = { ...tls, checkServerIdentity: () => undefined };
        break;
      case "verify-full":
        connection.ssl = tls ?? {};
        break;
      case undefined:
        break;
      default:
        throw new TypeError(
          `Unsupported PostgreSQL sslmode: ${String(sslMode)}`,
        );
    }
  }

  return {
    schema,
    driverOptions: Object.keys(connection).length ? { connection } : undefined,
  };
}
