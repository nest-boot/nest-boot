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

import { build } from "vite";

const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const commandDirectory = dirname(
  fileURLToPath(import.meta.resolve("@nest-boot/command/package.json")),
);

it("generates and bundles migrations through the CLI alone", async () => {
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
    const vite = join(directory, "node_modules/vite");
    await symlink(join(packageDirectory, "node_modules/vite"), vite, "dir");
    const src = join(directory, "src");
    await mkdir(src);
    await writeFile(
      join(src, "cli.ts"),
      `
import { EntitySchema } from '@mikro-orm/core';
import { PgliteDriver } from '@mikro-orm/pglite';
import { DatabaseModule } from '@nest-boot/database';
import { CommandFactory } from '@nest-boot/command';
class CoreRecord {}
const core = new EntitySchema({ class: CoreRecord, properties: { id: { type: 'integer', primary: true } } });
const feature = new EntitySchema({ name: 'FeatureRecord', properties: { id: { type: 'integer', primary: true } } });
const modules = import.meta.glob(
  ['./database/migrations/Migration*.ts', '!./database/migrations/*.d.ts'],
  { eager: true },
);
const migrationsList = Object.keys(modules).sort().map(path => {
  const name = path.split('/').pop().slice(0, -3);
  return { name, class: modules[path][name] };
});
await CommandFactory.run({ module: class CliModule {}, imports: [
  DatabaseModule.forRoot({ driver: PgliteDriver, dbName: 'memory://', entities: [core] }),
  DatabaseModule.forFeature({ migrationsList }),
  DatabaseModule.forFeatureAsync({ useFactory: () => Promise.resolve({ entities: [feature] }) }),
] });
`,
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
          },
        },
      );
      expect(result.status, result.stderr + result.stdout).toBe(0);
      return result.stdout;
    }

    const schema = run("schema", "create", "--dump");
    expect(schema).toContain('create table "core_record"');
    expect(schema).toContain('create table "feature_record"');
    expect(run("migration", "init")).toBe(
      "Created Migration00000000000000.ts\n",
    );
    await writeFile(
      join(src, "database/migrations/Migration00000000000000.d.ts"),
      "export declare class Migration00000000000000 {}",
    );
    run("migration", "create", "--blank", "--name", "proof");
    expect(run("migration", "pending")).toMatch(
      /^Migration00000000000000\nMigration\d+_proof\n$/,
    );
    await build({
      root: directory,
      configFile: false,
      logLevel: "silent",
      ssr: { external: true },
      build: { ssr: "src/cli.ts" },
    });
    expect(await readdir(join(directory, "dist"))).toEqual(["cli.js"]);
    await rm(src, { recursive: true });
    await rm(vite);
    expect(run("migration", "up")).toContain("Applied 2 migration(s).");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}, 60_000);
