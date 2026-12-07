import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Configuration, DataloaderType, type Options } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { TsMorphMetadataProvider } from "@mikro-orm/reflection";
import { ConfigService } from "@nest-boot/config";
import { NotFoundException } from "@nestjs/common";

import { EntityRepository } from "../repositories/entity.repository.js";
import { getDatabaseConfig } from "./get-database-config.util.js";

interface TlsFilePaths {
  clientCert: string;
  clientKey: string;
  rootCert: string;
}

/**
 * Creates a `ConfigService` instance for a given `DATABASE_URL` test value.
 * @param databaseUrl - Optional `DATABASE_URL` string.
 * @returns Configured `ConfigService` instance.
 */
function createConfigService(databaseUrl?: string): ConfigService {
  const configService = new ConfigService(
    databaseUrl === undefined ? {} : { DATABASE_URL: databaseUrl },
  );
  Reflect.set(configService, "skipProcessEnv", true);
  return configService;
}

/**
 * Runs the callback with temporary TLS fixture files.
 * @param callback - Work to execute in the supplied context.
 */
async function withTlsFiles(
  callback: (paths: TlsFilePaths) => Promise<void>,
): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nest-boot-database-"));
  const paths = {
    clientCert: join(directory, "client.crt"),
    clientKey: join(directory, "client.key"),
    rootCert: join(directory, "root.crt"),
  };

  try {
    await Promise.all([
      writeFile(paths.rootCert, "root certificate"),
      writeFile(paths.clientCert, "client certificate"),
      writeFile(paths.clientKey, "client key"),
    ]);
    await callback(paths);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

describe("getDatabaseConfig", () => {
  it("should load URL-based PostgreSQL config", async () => {
    const config = await getDatabaseConfig(
      createConfigService(
        "postgresql://user%40example.com:p%40ss%2Fword@localhost:5432/app",
      ),
    );

    expect(config).toMatchObject({
      colors: false,
      dataloader: DataloaderType.ALL,
      dbName: "app",
      debug: false,
      driver: PostgreSqlDriver,
      entities: ["dist/**/*.entity.js"],
      entitiesTs: ["src/**/*.entity.ts"],
      entityRepository: EntityRepository,
      host: "localhost",
      metadataCache: { enabled: false },
      schemaGenerator: {
        ignoreSchema: ["mastra"],
      },
      metadataProvider: TsMorphMetadataProvider,
      migrations: {
        path: "dist/database/migrations",
        pathTs: "src/database/migrations",
      },
      seeder: {
        defaultSeeder: "DatabaseSeeder",
        path: "dist/database/seeders",
        pathTs: "src/database/seeders",
      },
      password: "p@ss/word",
      port: 5432,
      timezone: "UTC",
      user: "user@example.com",
    });
    expect(config).not.toHaveProperty("clientUrl");
    expect((config as Options).seeder?.fileName?.("CustomSeeder")).toBe(
      "CustomSeeder",
    );
    expect((config as Options).findOneOrFailHandler).toEqual(
      expect.any(Function),
    );
    const notFoundError = (config as Options).findOneOrFailHandler?.("user", {
      id: "1",
    });
    expect(notFoundError).toBeInstanceOf(NotFoundException);
    expect(notFoundError?.message).toBe("User not found");
  });

  it("should load PostgreSQL query options", async () => {
    await expect(
      getDatabaseConfig(
        createConfigService(
          "postgresql://user:pass@[2001:db8::1]:5432/app?schema=tenant&sslmode=require&application_name=nest-boot",
        ),
      ),
    ).resolves.toMatchObject({
      dbName: "app",
      driver: PostgreSqlDriver,
      driverOptions: {
        connection: {
          application_name: "nest-boot",
          ssl: {},
        },
      },
      host: "2001:db8::1",
      password: "pass",
      port: 5432,
      schema: "tenant",
      user: "user",
    });
  });

  it("should load the postgres PostgreSQL URI form", async () => {
    await expect(
      getDatabaseConfig(
        createConfigService("postgres://user:pass@localhost/app"),
      ),
    ).resolves.toMatchObject({
      dbName: "app",
      driver: PostgreSqlDriver,
      host: "localhost",
      password: "pass",
      user: "user",
    });
  });

  it("should load a file URL as persistent PGlite config", async () => {
    await expect(
      getDatabaseConfig(
        createConfigService("file:///var/lib/nest-boot/app%20data.db"),
      ),
    ).resolves.toMatchObject({
      dbName: "/var/lib/nest-boot/app data.db",
      driver: PgliteDriver,
    });
  });

  it("should load a memory URL as in-memory PGlite config", async () => {
    await expect(
      getDatabaseConfig(createConfigService("memory://")),
    ).resolves.toMatchObject({
      dbName: "memory://",
      driver: PgliteDriver,
    });
  });

  it.each([
    ["postgresql", "sslmode=disable", { ssl: false }],
    ["postgresql", "sslmode=require", { ssl: { rejectUnauthorized: false } }],
    ["postgresql", "sslmode=verify-full", { ssl: {} }],
  ])(
    "should parse %s driver query option %s",
    async (protocol, query, expected) => {
      await expect(
        getDatabaseConfig(
          createConfigService(`${protocol}://user:pass@localhost/app?${query}`),
        ),
      ).resolves.toMatchObject({
        driverOptions: {
          connection: expected,
        },
      });
    },
  );

  it("should preserve omitted URL credentials and port", async () => {
    const config = await getDatabaseConfig(
      createConfigService("postgresql://db.internal"),
    );

    expect(config).toMatchObject({
      dbName: undefined,
      host: "db.internal",
      password: "",
      port: 0,
      user: "",
    });

    const mikroOrmConfig = new Configuration(config as Options, false);

    expect(
      mikroOrmConfig.getDriver().getConnection().getConnectionOptions(),
    ).toMatchObject({
      host: "db.internal",
      password: "",
      port: 0,
      user: "",
    });
  });

  it("should load PostgreSQL TLS files into structured SSL options", async () => {
    await withTlsFiles(async ({ clientCert, clientKey, rootCert }) => {
      const databaseUrl = new URL("postgresql://user:pass@localhost/app");
      databaseUrl.searchParams.set("sslmode", "verify-full");
      databaseUrl.searchParams.set("sslrootcert", rootCert);
      databaseUrl.searchParams.set("sslcert", clientCert);
      databaseUrl.searchParams.set("sslkey", clientKey);

      await expect(
        getDatabaseConfig(createConfigService(databaseUrl.href)),
      ).resolves.toMatchObject({
        driverOptions: {
          connection: {
            ssl: {
              ca: "root certificate",
              cert: "client certificate",
              key: "client key",
            },
          },
        },
      });
    });
  });

  it.each(["require", "verify-ca"])(
    "should map PostgreSQL sslmode=%s with a root certificate",
    async (sslMode) => {
      await withTlsFiles(async ({ rootCert }) => {
        const databaseUrl = new URL("postgresql://user:pass@localhost/app");
        databaseUrl.searchParams.set("sslmode", sslMode);
        databaseUrl.searchParams.set("sslrootcert", rootCert);

        const config = await getDatabaseConfig(
          createConfigService(databaseUrl.href),
        );
        const connection = config.driverOptions?.connection as Record<
          string,
          unknown
        >;
        const ssl = connection.ssl as Record<string, unknown>;

        expect(ssl).toMatchObject({
          ca: "root certificate",
          checkServerIdentity: expect.any(Function),
        });
        const checkServerIdentity = ssl.checkServerIdentity as () => undefined;

        checkServerIdentity();
      });
    },
  );

  it.each([
    ["postgresql://user:pass@localhost/app?sslmode=allow", "allow"],
    ["postgresql://user:pass@localhost/app?sslmode=prefer", "prefer"],
  ])(
    "should reject SSL fallback mode %s that structured options cannot express",
    async (databaseUrl, sslMode) => {
      await expect(
        getDatabaseConfig(createConfigService(databaseUrl)),
      ).rejects.toThrow(`Unsupported PostgreSQL sslmode: ${sslMode}`);
    },
  );

  it("should require sslrootcert for PostgreSQL verify-ca", async () => {
    await expect(
      getDatabaseConfig(
        createConfigService(
          "postgresql://user:pass@localhost/app?sslmode=verify-ca",
        ),
      ),
    ).rejects.toThrow("PostgreSQL sslmode=verify-ca requires sslrootcert");
  });

  it.each([
    [
      "postgresql://user:pass@localhost/app?ssl=true",
      "Unsupported PostgreSQL DATABASE_URL parameter: ssl",
    ],
    [
      "postgresql://user:pass@localhost/app?ssl=1",
      "Unsupported PostgreSQL DATABASE_URL parameter: ssl",
    ],
    [
      "postgresql://user:pass@localhost/app?uselibpqcompat=true",
      "Unsupported PostgreSQL DATABASE_URL parameter: uselibpqcompat",
    ],
    [
      "postgresql://user:pass@localhost/app?sslmode=no-verify",
      "Unsupported PostgreSQL sslmode: no-verify",
    ],
  ])("should reject non-standard database URL options", async (url, error) => {
    await expect(getDatabaseConfig(createConfigService(url))).rejects.toThrow(
      error,
    );
  });

  it.each([
    "mysql://localhost/app",
    "mysql2://localhost/app",
    "sqlite:///var/lib/app.db",
  ])("should reject non-standard database URL %s", async (databaseUrl) => {
    await expect(
      getDatabaseConfig(createConfigService(databaseUrl)),
    ).rejects.toThrow(
      `Unsupported DATABASE_URL protocol: ${new URL(databaseUrl).protocol}`,
    );
  });

  it("should reject unsupported database URL protocols", async () => {
    await expect(
      getDatabaseConfig(createConfigService("mongodb://localhost/app")),
    ).rejects.toThrow("Unsupported DATABASE_URL protocol: mongodb:");
  });

  it("should return undefined connection fields when DATABASE_URL is absent", async () => {
    await expect(
      getDatabaseConfig(createConfigService()),
    ).resolves.toMatchObject({
      dbName: undefined,
      driver: undefined,
      host: undefined,
      password: undefined,
      port: undefined,
      user: undefined,
    });
  });
});
