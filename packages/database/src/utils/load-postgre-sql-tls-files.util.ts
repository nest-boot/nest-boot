import { loadTlsFiles } from "./load-tls-files.util.js";

/**
 * Returns postgreSQL TLS options with certificate paths resolved to contents.
 * @param connection - Driver connection options.
 * @returns PostgreSQL TLS options with certificate paths resolved to contents.
 */
export async function loadPostgreSqlTlsFiles(
  connection: Record<string, unknown>,
): Promise<Record<string, unknown> | undefined> {
  const ssl = await loadTlsFiles([
    [connection.sslrootcert, "ca"],
    [connection.sslcert, "cert"],
    [connection.sslkey, "key"],
  ]);

  delete connection.sslrootcert;
  delete connection.sslcert;
  delete connection.sslkey;

  return ssl;
}
