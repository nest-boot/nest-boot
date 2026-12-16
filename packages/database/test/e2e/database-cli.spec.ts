import { spawnSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const commandDirectory = dirname(
  fileURLToPath(import.meta.resolve("@nest-boot/command/package.json")),
);

it.each([false, true])(
  "runs database commands through nb without a MikroORM config file (production: %s)",
  async (production) => {
    const directory = await mkdtemp(join(tmpdir(), "nb-database-process-"));
    try {
      await mkdir(join(directory, "node_modules/@nest-boot"), {
        recursive: true,
      });
      await symlink(
        packageDirectory,
        join(directory, "node_modules/@nest-boot/database"),
        "dir",
      );
      await symlink(
        commandDirectory,
        join(directory, "node_modules/@nest-boot/command"),
        "dir",
      );
      await symlink(
        join(packageDirectory, "node_modules/@mikro-orm"),
        join(directory, "node_modules/@mikro-orm"),
        "dir",
      );
      await writeFile(
        join(directory, "package.json"),
        JSON.stringify({ type: "module" }),
      );
      if (!production) {
        await symlink(
          join(packageDirectory, "node_modules/vite"),
          join(directory, "node_modules/vite"),
          "dir",
        );
      }
      const output = production ? "dist" : "src";
      const extension = production ? "js" : "ts";
      const seeders = join(directory, output, "database/seeders");
      await mkdir(seeders, { recursive: true });
      await writeFile(
        join(directory, output, `cli.${extension}`),
        `
import { EntitySchema } from '@mikro-orm/core';
import { PgliteDriver } from '@mikro-orm/pglite';
import { DatabaseModule } from '@nest-boot/database';
import { CommandFactory, CommandModule } from '@nest-boot/command';
import { CoreRecord } from './record.js';
const core = new EntitySchema({ class: CoreRecord, properties: { id: { type: 'integer', primary: true } } });
const feature = new EntitySchema({ name: 'FeatureRecord', properties: { id: { type: 'integer', primary: true } } });
await CommandFactory.run({ module: class CliModule {}, imports: [
  CommandModule,
  DatabaseModule.forRoot({ driver: PgliteDriver, dbName: 'memory://', entities: [core], migrations: { path: 'dist/migrations', pathTs: 'src/migrations', emit: '${production ? "cjs" : "ts"}' } }),
  DatabaseModule.forFeatureAsync({ useFactory: () => Promise.resolve({ entities: [feature] }) }),
] });
`,
      );
      await writeFile(
        join(directory, output, `record.${extension}`),
        "export class CoreRecord {}",
      );
      await writeFile(
        join(seeders, `DatabaseSeeder.${extension}`),
        `import { CoreRecord } from '../../record.js';
export class DatabaseSeeder {
  async run(em) {
    if (em.getMetadata(CoreRecord).class !== CoreRecord) throw new Error('Duplicate entity class');
  }
}`,
      );
      /**
       * Runs a database command in the fixture and checks its exit code.
       * @param args - Arguments following `nb database`.
       * @returns Standard output from the command.
       */
      function run(...args: string[]) {
        const result = spawnSync(
          process.execPath,
          [join(commandDirectory, "bin/nb"), "database", ...args],
          {
            cwd: directory,
            encoding: "utf8",
            timeout: 20000,
            env: {
              ...process.env,
              VITEST: undefined,
              NODE_ENV: production ? "production" : "development",
            },
          },
        );
        expect(result.status, result.stderr + result.stdout).toBe(0);
        return result.stdout;
      }

      expect(run("seeder", "run")).toContain("Executed DatabaseSeeder.");
      const schema = run("schema", "create", "--dump");
      expect(schema).toContain('create table "core_record"');
      expect(schema).toContain('create table "feature_record"');
      expect(run("migration", "init")).toBe(
        `Created Migration00000000000000.${production ? "cjs" : "ts"}\n`,
      );
      run("migration", "create", "--blank", "--name", "proof");
      expect(
        (await readdir(join(directory, output, "migrations"))).some((name) =>
          name.endsWith(production ? "_proof.cjs" : "_proof.ts"),
        ),
      ).toBe(true);
      run("migration", "up");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  },
  60_000,
);
