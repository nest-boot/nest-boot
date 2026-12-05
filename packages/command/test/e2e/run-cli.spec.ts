import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageDirectory = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const executable = join(packageDirectory, "bin/nb");
const testApplication = join(packageDirectory, "test/fixtures/cli-app");
let project: string;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), "nest-boot-cli-"));
  mkdirSync(join(project, "node_modules/@nest-boot"), { recursive: true });
  symlinkSync(
    packageDirectory,
    join(project, "node_modules/@nest-boot/command"),
    "dir",
  );
  symlinkSync(
    join(packageDirectory, "node_modules/@nest-boot/request-context"),
    join(project, "node_modules/@nest-boot/request-context"),
    "dir",
  );
  symlinkSync(
    join(packageDirectory, "node_modules/@nestjs"),
    join(project, "node_modules/@nestjs"),
    "dir",
  );
  writeFileSync(
    join(project, "package.json"),
    JSON.stringify({ type: "module" }),
  );
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

/**
 * Writes a file into the isolated fixture project.
 * @param path - File relative to the fixture project.
 * @param content - File contents.
 */
function write(path: string, content: string) {
  mkdirSync(dirname(join(project, path)), { recursive: true });
  writeFileSync(join(project, path), content);
}

/**
 * Executes `bin/nb` in the isolated fixture project.
 * @param args - CLI arguments.
 * @param production - Prefer built output when true.
 * @returns The child process result.
 */
function run(args: string[] = [], production = false) {
  return spawnSync(process.execPath, [executable, ...args], {
    cwd: project,
    encoding: "utf8",
    timeout: 15_000,
    env: {
      ...process.env,
      NODE_ENV: production ? "production" : "development",
    },
  });
}

const sourceConfig = JSON.parse(
  readFileSync(join(testApplication, "tsconfig.json"), "utf8"),
) as { compilerOptions: Record<string, unknown>; include: string[] };
const commands = readFileSync(
  join(testApplication, "src/app/hello.command.ts"),
  "utf8",
);

const built = `
import { BaseCommand, Command, CommandFactory, CommandModule } from '@nest-boot/command';
import { Module } from '@nestjs/common';
class BuiltCommand extends BaseCommand { async execute() { this.context.stdout.write('BUILT'); } }
Command({ paths: [['built']] })(BuiltCommand);
class AppModule {}
Module({ imports: [CommandModule], providers: [BuiltCommand] })(AppModule);
void CommandFactory.run(AppModule);
`;

it("executes a source Nest CLI with decorators, path aliases, dynamic imports, and CJS/package-exports interop", () => {
  cpSync(join(testApplication, "src"), join(project, "src"), {
    recursive: true,
  });
  write(
    "tsconfig.json",
    JSON.stringify({
      ...sourceConfig,
      compilerOptions: {
        ...sourceConfig.compilerOptions,
        paths: {
          "@/*": ["${configDir}/src/*"],
        },
      },
    }),
  );
  write(
    "node_modules/fixture-package/package.json",
    JSON.stringify({
      type: "module",
      exports: { ".": "./index.js", "./*": "./*.js" },
    }),
  );
  write(
    "node_modules/fixture-package/index.js",
    "export { value } from './worker.js';",
  );
  write(
    "node_modules/fixture-package/worker.js",
    "export const value = 'PKG';",
  );
  write(
    "node_modules/fixture-package/worker.ts",
    "export const value: string = 'WRONG_SOURCE';",
  );
  write("src/app/worker.cjs", "module.exports = { cjsTag: 'CJS' };");
  write(
    "src/app/app.module.js",
    "throw new Error('Loaded stale app.module.js');",
  );
  write("src/app/punctuation.js", "export const punctuation = 'STALE';");
  write(
    "src/cli.ts",
    readFileSync(join(testApplication, "src/cli.ts"), "utf8").replace(
      "./app/app.module.js",
      "@/app/app.module.js",
    ),
  );
  write(
    "src/app/hello.command.ts",
    `import { value as pkgTag } from "fixture-package";\nimport cjsWorker from "./worker.cjs";\n` +
      commands
        .replace("./greeting.service.js", "@/app/greeting.service.js")
        .replace(
          'const { punctuation } = await import("./punctuation.js");',
          'const { punctuation } = await import("@/app/punctuation.js");\n    this.context.stdout.write(`${pkgTag}:${cjsWorker.cjsTag}\\n`);',
        ),
  );

  const result = run(["hello", "Alice", "--loud"]);
  expect(result.stderr).not.toMatch(/Error|SyntaxError|TSError/);
  expect(result.status).toBe(0);
  expect(result.stdout).toContain("PKG:CJS");
  expect(result.stdout).toContain("SOURCE:ALICE!");
  expect(result.stdout).toContain("CLOSED");
  expect(result.stdout).not.toContain("STALE");
});

it("prefers built output in production and supports standalone dist/cli.js execution", () => {
  cpSync(join(testApplication, "src"), join(project, "src"), {
    recursive: true,
  });
  write(
    "tsconfig.json",
    readFileSync(join(testApplication, "tsconfig.json"), "utf8"),
  );
  write("dist/cli.js", built);

  const prod = run(["built"], true);
  expect(prod.status).toBe(0);
  expect(prod.stdout).toBe("BUILT");

  const direct = spawnSync(process.execPath, ["dist/cli.js", "built"], {
    cwd: project,
    encoding: "utf8",
    timeout: 15_000,
  });
  expect(direct.status, direct.stderr).toBe(0);
  expect(direct.stdout).toBe("BUILT");
});

it("propagates missing entries, custom exit codes, syntax diagnostics, and non-Error throws without falling back to dist/cli.js", () => {
  const missing = run();
  expect(missing.status).toBe(1);
  expect(missing.stderr).toContain("CLI entry not found");

  write("dist/cli.js", built);
  write("tsconfig.json", JSON.stringify(sourceConfig));

  write("src/cli.ts", "console.log(process.argv[1]); process.exitCode = 7;");
  const customExit = run();
  expect(customExit.status).toBe(7);
  expect(customExit.stdout.trim()).toBe(join(project, "src/cli.ts"));

  write("src/cli.ts", "export const value: = 1;");
  const syntax = run(["built"]);
  expect(syntax.status).toBe(1);
  expect(syntax.stderr).toContain("TS1110");
  expect(syntax.stdout).toBe("");

  write("src/cli.ts", "throw 'Entry bootstrap failed';");
  const nonError = run(["built"]);
  expect(nonError.status).toBe(1);
  expect(nonError.stderr).toContain("Entry bootstrap failed");
  expect(nonError.stdout).not.toContain("BUILT");
});

it("links nb during a fresh workspace installation before compiled output exists", () => {
  const manifest = JSON.parse(
    readFileSync(join(packageDirectory, "package.json"), "utf8"),
  ) as {
    version: string;
    type: string;
    bin: Record<string, string>;
  };
  write("workspace/package.json", JSON.stringify({ private: true }));
  write("workspace/pnpm-workspace.yaml", "packages:\n  - packages/*\n");
  write(
    "workspace/packages/command/package.json",
    JSON.stringify({
      name: "@fixture/command",
      version: manifest.version,
      type: manifest.type,
      bin: manifest.bin,
    }),
  );
  const binDirectory = join(packageDirectory, "bin");
  if (existsSync(binDirectory)) {
    for (const name of readdirSync(binDirectory)) {
      write(
        `workspace/packages/command/bin/${name}`,
        readFileSync(join(binDirectory, name), "utf8"),
      );
    }
  }
  write(
    "workspace/packages/app/package.json",
    JSON.stringify({
      name: "fixture-app",
      private: true,
      dependencies: { "@fixture/command": "workspace:*" },
    }),
  );
  const installed = spawnSync(
    "pnpm",
    ["install", "--offline", "--ignore-scripts"],
    {
      cwd: join(project, "workspace"),
      encoding: "utf8",
      timeout: 15_000,
    },
  );
  expect(installed.status, installed.stdout + installed.stderr).toBe(0);
  expect(
    existsSync(join(project, "workspace/packages/app/node_modules/.bin/nb")),
  ).toBe(true);
  write(
    "workspace/packages/command/dist/cli.js",
    "console.log('WORKSPACE CLI');\n",
  );
  const result = spawnSync("pnpm", ["exec", "nb"], {
    cwd: join(project, "workspace/packages/app"),
    encoding: "utf8",
    timeout: 15_000,
  });
  expect(result.status, result.stdout + result.stderr).toBe(0);
  expect(result.stdout.trim()).toBe("WORKSPACE CLI");
}, 20_000);
