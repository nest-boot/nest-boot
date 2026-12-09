#!/usr/bin/env node
/**
 * Validates TypeScript/JavaScript code snippets and bilingual documentation parity
 * across `.agents/skills` (`.md`) and `apps/docs/content/docs` (`.mdx`).
 *
 * Checks enforced:
 * 1. Bilingual MDX & `meta.json` parity (`<slug>.mdx` <-> `<slug>.zh-Hans.mdx`), balanced
 *    code fences, and zero trailing whitespace across `apps/docs/content/docs/`.
 * 2. Zero TypeScript AST syntax errors (`ts.createSourceFile` `parseDiagnostics`) across
 *    all fenced `ts` / `tsx` / `typescript` / `mts` / `cts` / `js` / `jsx` / `mjs` / `cjs`
 *    code blocks (unless opted out with `snippet-check=false` in the fence header).
 * 3. Exact `@nest-boot/<pkg>` package & subpath export verification against workspace source
 *    entrypoints (`packages/<pkg>/package.json` `exports` -> `packages/<pkg>/src/`) via the
 *    TypeScript TypeChecker (`checker.getExportsOfModule`), covering static imports,
 *    re-exports, dynamic `import()`, `require()`, and `import("...")` type queries.
 * 4. Explicit ESM runtime file extensions (`.js`, `.json`, `.mjs`, `.cjs`, `.css`, etc.)
 *    on relative (`./`, `../`) and `@/` path-alias specifiers.
 * 5. `@nest-boot/logger` call discipline (rejecting `.info(...)` and Pino-ordered
 *    `logger.log({ ... }, "message")` object-first calls) plus all non-type-checked
 *    `@nest-boot/eslint` AST rules (`graphql-require-description`,
 *    `graphql-no-direct-nestjs-import`, `graphql-field-definite-assignment`,
 *    `database-entity-property-definite-assignment`, `database-entity-property-no-spread`,
 *    `database-no-redundant-module-import`, `logger-no-direct-nestjs-import`, etc.).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import ts from "typescript";

import { isMainModule } from "./update-readme.mjs";

const CODE_FENCE_LANGUAGES = new Set([
  "ts",
  "tsx",
  "typescript",
  "mts",
  "cts",
  "js",
  "jsx",
  "javascript",
  "mjs",
  "cjs",
]);

const JSX_LANGUAGES = new Set(["tsx", "jsx"]);

const VALID_RUNTIME_EXTENSION_PATTERN =
  /\.(?:[cm]?js|json|css|svg|png|jpe?g|gif|webp|ico|wasm)$/i;

const LOGGER_LEVEL_METHODS = new Set([
  "log",
  "warn",
  "error",
  "debug",
  "verbose",
]);

/**
 * Recursively collects files under `rootDir` matching any extension in `extensions`.
 * @param {string} rootDir - Directory to traverse.
 * @param {string[]} extensions - File suffixes to match (e.g. `[".md"]`).
 * @param {string[]} [results] - Accumulator array.
 * @returns {string[]} Sorted absolute file paths.
 */
function collectFiles(rootDir, extensions, results = []) {
  if (!existsSync(rootDir) || !statSync(rootDir).isDirectory()) {
    return results;
  }
  const entries = readdirSync(rootDir).sort((a, b) => a.localeCompare(b));
  for (const entry of entries) {
    const fullPath = join(rootDir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectFiles(fullPath, extensions, results);
    } else if (extensions.some((ext) => entry.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Extracts fenced code blocks from a Markdown or MDX document, honoring CommonMark
 * list indentation on fenced blocks.
 * @param {string} filePath - Absolute file path.
 * @param {string} content - Raw file content.
 * @returns {{ blocks: Array<{ filePath: string, startLine: number, lang: string, metaTokens: string[], code: string }>, unbalanced: boolean }} Extracted blocks.
 */
export function extractFencedCodeBlocks(filePath, content) {
  const lines = content.split(/\r?\n/);
  /** @type {Array<{ filePath: string, startLine: number, lang: string, metaTokens: string[], code: string }>} */
  const blocks = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLength = 0;
  let fenceIndent = 0;
  let lang = "";
  /** @type {string[]} */
  let metaTokens = [];
  let startLine = 0;
  /** @type {string[]} */
  let buffer = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = /^(\s*)(`{3,}|~{3,})(.*)$/.exec(line);
    if (match) {
      const [, leadingSpaces, marker, trailing] = match;
      if (!inFence) {
        inFence = true;
        fenceIndent = leadingSpaces.length;
        fenceChar = marker[0];
        fenceLength = marker.length;
        const infoTokens = trailing.trim().split(/\s+/).filter(Boolean);
        lang = (infoTokens[0] ?? "").toLowerCase();
        metaTokens = infoTokens.slice(1);
        startLine = index + 1;
        buffer = [];
        continue;
      }
      if (
        marker[0] === fenceChar &&
        marker.length >= fenceLength &&
        trailing.trim() === ""
      ) {
        blocks.push({
          filePath,
          startLine,
          lang,
          metaTokens,
          code: buffer.join("\n"),
        });
        inFence = false;
        fenceChar = "";
        fenceLength = 0;
        fenceIndent = 0;
        continue;
      }
    }

    if (inFence) {
      if (fenceIndent > 0) {
        let stripCount = 0;
        while (
          stripCount < fenceIndent &&
          stripCount < line.length &&
          line[stripCount] === " "
        ) {
          stripCount += 1;
        }
        buffer.push(line.slice(stripCount));
      } else {
        buffer.push(line);
      }
    }
  }

  return { blocks, unbalanced: inFence };
}

/**
 * Resolves a `package.json` `exports` entry target string (`import` -> `default` -> `types` -> `node`).
 * @param {unknown} target - Export condition value.
 * @returns {string | undefined} Relative target path if resolvable.
 */
function resolveExportTarget(target) {
  if (typeof target === "string") {
    return target;
  }
  if (typeof target === "object" && target !== null && !Array.isArray(target)) {
    const record = /** @type {Record<string, unknown>} */ (target);
    for (const key of ["import", "default", "types", "node"]) {
      if (Object.hasOwn(record, key)) {
        const resolved = resolveExportTarget(record[key]);
        if (resolved) {
          return resolved;
        }
      }
    }
  }
  return undefined;
}

/**
 * Maps a compiled package export target (e.g. `./dist/index.js`) back to its TypeScript source file.
 * @param {string} pkgDir - Absolute package directory (`packages/<name>`).
 * @param {string} rawTarget - Target path from `package.json`.
 * @returns {string | undefined} Existing TypeScript source entrypoint path.
 */
function resolveSourceEntrypoint(pkgDir, rawTarget) {
  const normalized = rawTarget
    .replace(/^\.\/dist\//, "src/")
    .replace(/^\.\//, "")
    .replace(/\.d\.ts$/, ".ts")
    .replace(/\.js$/, ".ts");

  const directCandidate = join(pkgDir, normalized);
  if (existsSync(directCandidate) && statSync(directCandidate).isFile()) {
    return directCandidate;
  }
  const indexCandidate = join(pkgDir, normalized, "index.ts");
  if (existsSync(indexCandidate) && statSync(indexCandidate).isFile()) {
    return indexCandidate;
  }
  return undefined;
}

/**
 * Builds a map of published `@nest-boot/<pkg>` module specifiers to their exported symbol sets
 * using the TypeScript TypeChecker over `packages/<pkg>/src/`.
 * @param {string} repoRoot - Repository root path.
 * @param {string[]} errors - Accumulated validation errors.
 * @returns {{ hasPackagesDir: boolean, tsExports: Map<string, Set<string>>, jsonSpecifiers: Set<string> }} Export catalog.
 */
function loadWorkspaceExports(repoRoot, errors) {
  const packagesRoot = join(repoRoot, "packages");
  /** @type {Map<string, Set<string>>} */
  const tsExports = new Map();
  /** @type {Set<string>} */
  const jsonSpecifiers = new Set();

  if (!existsSync(packagesRoot) || !statSync(packagesRoot).isDirectory()) {
    return { hasPackagesDir: false, tsExports, jsonSpecifiers };
  }

  /** @type {Map<string, string>} */
  const specToSourcePath = new Map();
  const pkgDirs = readdirSync(packagesRoot).sort((a, b) => a.localeCompare(b));

  for (const dirName of pkgDirs) {
    const pkgDir = join(packagesRoot, dirName);
    const pkgJsonPath = join(pkgDir, "package.json");
    if (!existsSync(pkgJsonPath) || !statSync(pkgJsonPath).isFile()) {
      continue;
    }

    const pkgJson = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
    const pkgName = pkgJson.name;
    if (typeof pkgName !== "string" || !pkgName.startsWith("@nest-boot/")) {
      continue;
    }

    jsonSpecifiers.add(`${pkgName}/package.json`);
    const exportsField =
      pkgJson.exports ??
      (typeof pkgJson.main === "string" ? { ".": pkgJson.main } : {});

    const entries =
      typeof exportsField === "string"
        ? [[".", exportsField]]
        : Object.entries(exportsField);

    for (const [subpath, target] of entries) {
      if (subpath === "./package.json") {
        continue;
      }
      const specifier =
        subpath === "."
          ? pkgName
          : `${pkgName}/${subpath.replace(/^\.\//, "")}`;
      const rawTarget = resolveExportTarget(target);
      if (!rawTarget) {
        continue;
      }
      if (rawTarget.endsWith(".json") || specifier.endsWith(".json")) {
        jsonSpecifiers.add(specifier);
        continue;
      }
      const sourcePath = resolveSourceEntrypoint(pkgDir, rawTarget);
      if (!sourcePath) {
        errors.push(
          `${relative(repoRoot, pkgJsonPath)}: cannot resolve source entrypoint for export "${specifier}" (${rawTarget})`,
        );
        continue;
      }
      specToSourcePath.set(specifier, sourcePath);
    }
  }

  const rootFiles = [...new Set(specToSourcePath.values())];
  if (rootFiles.length > 0) {
    const program = ts.createProgram(rootFiles, {
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      module: ts.ModuleKind.NodeNext,
      target: ts.ScriptTarget.ESNext,
      experimentalDecorators: true,
      skipLibCheck: true,
    });
    const checker = program.getTypeChecker();

    for (const [specifier, sourcePath] of specToSourcePath) {
      const sourceFile = program.getSourceFile(sourcePath);
      const moduleSymbol = sourceFile
        ? checker.getSymbolAtLocation(sourceFile)
        : undefined;
      const exportedNames = new Set(
        moduleSymbol
          ? checker.getExportsOfModule(moduleSymbol).map((sym) => sym.getName())
          : [],
      );
      tsExports.set(specifier, exportedNames);
    }
  }

  return { hasPackagesDir: true, tsExports, jsonSpecifiers };
}

/**
 * Loads ESLint `Linter` configured with all non-type-checked `@nest-boot/eslint` rules
 * when `packages/eslint` is present in `repoRoot`.
 * @param {string} repoRoot - Repository root path.
 * @param {string[]} errors - Accumulated validation errors.
 * @returns {Promise<((code: string, isJsx: boolean) => Array<{ line: number, ruleId: string | null, message: string }>) | null>} Snippet linter callback.
 */
async function loadSnippetEslintVerifier(repoRoot, errors) {
  const eslintPkgDir = join(repoRoot, "packages", "eslint");
  if (!existsSync(eslintPkgDir) || !statSync(eslintPkgDir).isDirectory()) {
    return null;
  }

  const builtPluginPath = join(eslintPkgDir, "dist", "index.js");
  if (!existsSync(builtPluginPath)) {
    errors.push(
      `packages/eslint/dist/index.js not found; run \`pnpm --filter @nest-boot/eslint build\` before running snippet validation.`,
    );
    return null;
  }

  const pkgRequire = createRequire(join(eslintPkgDir, "package.json"));
  const [{ Linter }, tseslintModule, pluginModule] = await Promise.all([
    import(pathToFileURL(pkgRequire.resolve("eslint")).href),
    import(pathToFileURL(pkgRequire.resolve("typescript-eslint")).href),
    import(pathToFileURL(builtPluginPath).href),
  ]);

  const nestBootPlugin = pluginModule.default ?? pluginModule;
  const tsParser = tseslintModule.default?.parser ?? tseslintModule.parser;

  /** @type {Record<string, "error">} */
  const rules = {};
  for (const [ruleName, ruleDef] of Object.entries(
    nestBootPlugin.rules ?? {},
  )) {
    if (ruleName === "test-layout") {
      continue;
    }
    if (ruleDef?.meta?.docs?.requiresTypeChecking) {
      continue;
    }
    rules[`nest-boot/${ruleName}`] = "error";
  }

  const linter = new Linter({ configType: "flat" });
  const flatConfig = [
    {
      files: ["**/*.ts", "**/*.tsx"],
      languageOptions: {
        parser: tsParser,
        ecmaVersion: "latest",
        sourceType: "module",
        parserOptions: {
          ecmaFeatures: { jsx: true },
        },
      },
      plugins: {
        "nest-boot": nestBootPlugin,
      },
      rules,
    },
  ];

  return (code, isJsx) =>
    linter
      .verify(code, flatConfig, isJsx ? "snippet.tsx" : "snippet.ts")
      .map((msg) => ({
        line: msg.line ?? 1,
        ruleId: msg.ruleId ?? null,
        message: msg.message,
      }));
}

/**
 * Validates bilingual file parity (`EN` <-> `zh-Hans`), balanced fences, and trailing
 * whitespace across `apps/docs/content/docs/`.
 * @param {string} repoRoot - Repository root path.
 * @param {string[]} mdxFiles - Collected `.mdx` files under `apps/docs/content/docs/`.
 * @param {string[]} errors - Accumulated validation errors.
 */
function validateDocsStructureAndParity(repoRoot, mdxFiles, errors) {
  const docsContentRoot = join(repoRoot, "apps", "docs", "content", "docs");
  if (
    !existsSync(docsContentRoot) ||
    !statSync(docsContentRoot).isDirectory()
  ) {
    return;
  }

  const relMdx = mdxFiles.map((full) => relative(docsContentRoot, full));
  const enPages = new Set(
    relMdx.filter((rel) => !rel.endsWith(".zh-Hans.mdx")),
  );
  const zhPages = new Set(
    relMdx
      .filter((rel) => rel.endsWith(".zh-Hans.mdx"))
      .map((rel) => rel.replace(/\.zh-Hans\.mdx$/, ".mdx")),
  );

  for (const enPage of enPages) {
    if (!zhPages.has(enPage)) {
      errors.push(
        `apps/docs/content/docs/${enPage}: missing matching zh-Hans translation page "${enPage.replace(/\.mdx$/, ".zh-Hans.mdx")}"`,
      );
    }
  }
  for (const zhBasePage of zhPages) {
    if (!enPages.has(zhBasePage)) {
      errors.push(
        `apps/docs/content/docs/${zhBasePage.replace(/\.mdx$/, ".zh-Hans.mdx")}: missing matching English page "${zhBasePage}"`,
      );
    }
  }

  const metaFiles = collectFiles(docsContentRoot, [".json"]).map((full) =>
    relative(docsContentRoot, full),
  );
  const enMeta = new Set(
    metaFiles.filter((rel) => /(?:^|[/\\])meta\.json$/.test(rel)),
  );
  const zhMeta = new Set(
    metaFiles
      .filter((rel) => /(?:^|[/\\])meta\.zh-Hans\.json$/.test(rel))
      .map((rel) => rel.replace(/meta\.zh-Hans\.json$/, "meta.json")),
  );

  for (const metaPath of enMeta) {
    if (!zhMeta.has(metaPath)) {
      errors.push(
        `apps/docs/content/docs/${metaPath}: missing matching "${metaPath.replace(/meta\.json$/, "meta.zh-Hans.json")}"`,
      );
    }
  }
  for (const metaBasePath of zhMeta) {
    if (!enMeta.has(metaBasePath)) {
      errors.push(
        `apps/docs/content/docs/${metaBasePath.replace(/meta\.json$/, "meta.zh-Hans.json")}: missing matching "${metaBasePath}"`,
      );
    }
  }

  for (const mdxPath of mdxFiles) {
    const content = readFileSync(mdxPath, "utf8");
    const lines = content.split(/\r?\n/);
    if (lines.at(-1) === "") {
      lines.pop();
    }
    const relPath = relative(repoRoot, mdxPath);
    for (let index = 0; index < lines.length; index += 1) {
      if (/[ \t]$/.test(lines[index])) {
        errors.push(`${relPath}:${index + 1}: trailing whitespace`);
      }
    }
  }
}

/**
 * Checks a module specifier inside a snippet against ESM extension rules and `@nest-boot/*` exports.
 * @param {object} options - Validation context.
 * @param {string} options.specifier - Module specifier string.
 * @param {string} options.location - Human-readable `file:line` label.
 * @param {ts.ImportClause | undefined} [options.importClause] - Optional import clause.
 * @param {ts.NamedExportBindings | undefined} [options.exportClause] - Optional export clause.
 * @param {{ hasPackagesDir: boolean, tsExports: Map<string, Set<string>>, jsonSpecifiers: Set<string> }} options.exportCatalog - Workspace export catalog.
 * @param {boolean} options.hasEslintVerifier - Whether `@nest-boot/eslint` AST rules are active.
 * @param {string[]} options.errors - Accumulated validation errors.
 */
function validateModuleSpecifier({
  specifier,
  location,
  importClause,
  exportClause,
  exportCatalog,
  hasEslintVerifier,
  errors,
}) {
  if (
    specifier.startsWith("./") ||
    specifier.startsWith("../") ||
    specifier.startsWith("@/")
  ) {
    if (!VALID_RUNTIME_EXTENSION_PATTERN.test(specifier)) {
      errors.push(
        `${location}: relative or @/ alias import "${specifier}" must include an explicit runtime extension such as ".js"`,
      );
    }
  }

  if (!hasEslintVerifier) {
    if (specifier === "@nestjs/graphql") {
      errors.push(
        `${location}: import GraphQL decorators and helpers from "@nest-boot/graphql" instead of "@nestjs/graphql"`,
      );
    }
    if (
      specifier === "@nestjs/common" &&
      importClause?.namedBindings &&
      ts.isNamedImports(importClause.namedBindings)
    ) {
      for (const element of importClause.namedBindings.elements) {
        if ((element.propertyName ?? element.name).text === "Logger") {
          errors.push(
            `${location}: import Logger from "@nest-boot/logger" instead of "@nestjs/common"`,
          );
        }
      }
    }
  }

  if (!exportCatalog.hasPackagesDir || !specifier.startsWith("@nest-boot/")) {
    return;
  }

  if (exportCatalog.jsonSpecifiers.has(specifier)) {
    if (
      importClause?.namedBindings &&
      ts.isNamedImports(importClause.namedBindings)
    ) {
      errors.push(
        `${location}: JSON entrypoint "${specifier}" does not support named TypeScript exports`,
      );
    }
    return;
  }

  const exportedNames = exportCatalog.tsExports.get(specifier);
  if (!exportedNames) {
    errors.push(
      `${location}: unknown @nest-boot/* package or subpath "${specifier}"`,
    );
    return;
  }

  if (importClause?.name && !exportedNames.has("default")) {
    errors.push(
      `${location}: "${specifier}" has no default export (imported as "${importClause.name.text}")`,
    );
  }

  if (
    importClause?.namedBindings &&
    ts.isNamedImports(importClause.namedBindings)
  ) {
    for (const element of importClause.namedBindings.elements) {
      const symbolName = (element.propertyName ?? element.name).text;
      if (!exportedNames.has(symbolName)) {
        errors.push(
          `${location}: symbol "${symbolName}" is not exported from "${specifier}"`,
        );
      }
    }
  }

  if (exportClause && ts.isNamedExports(exportClause)) {
    for (const element of exportClause.elements) {
      const symbolName = (element.propertyName ?? element.name).text;
      if (!exportedNames.has(symbolName)) {
        errors.push(
          `${location}: symbol "${symbolName}" is not exported from "${specifier}"`,
        );
      }
    }
  }
}

/**
 * Validates all TypeScript/JavaScript code snippets across `.agents/skills` and `apps/docs/content/docs`.
 * @param {string} repoRoot - Repository root path.
 * @param {string[]} errors - Accumulated validation errors.
 * @param {{ skipFenceCheckedPaths?: Set<string> }} [options] - Optional coordination flags.
 * @returns {Promise<{ filesScanned: number, snippetsChecked: number }>} Validation summary counts.
 */
export async function validateRepositorySnippets(
  repoRoot,
  errors,
  options = {},
) {
  const skillsRoot = join(repoRoot, ".agents", "skills");
  const docsContentRoot = join(repoRoot, "apps", "docs", "content", "docs");
  const agentsMdPath = join(repoRoot, "AGENTS.md");

  const skillFiles = collectFiles(skillsRoot, [".md"]);
  const mdxFiles = collectFiles(docsContentRoot, [".mdx"]);
  const rootAgentFiles =
    existsSync(agentsMdPath) && statSync(agentsMdPath).isFile()
      ? [agentsMdPath]
      : [];

  validateDocsStructureAndParity(repoRoot, mdxFiles, errors);

  const exportCatalog = loadWorkspaceExports(repoRoot, errors);
  const eslintVerify = await loadSnippetEslintVerifier(repoRoot, errors);

  const allFiles = [...rootAgentFiles, ...skillFiles, ...mdxFiles];
  let snippetsChecked = 0;

  for (const filePath of allFiles) {
    const content = readFileSync(filePath, "utf8");
    const relFilePath = relative(repoRoot, filePath);
    const { blocks, unbalanced } = extractFencedCodeBlocks(filePath, content);

    if (unbalanced && !options.skipFenceCheckedPaths?.has(filePath)) {
      errors.push(`${relFilePath}: unbalanced fenced code blocks`);
    }

    for (const block of blocks) {
      if (!CODE_FENCE_LANGUAGES.has(block.lang)) {
        continue;
      }
      if (block.metaTokens.includes("snippet-check=false")) {
        continue;
      }

      snippetsChecked += 1;
      const isJsx = JSX_LANGUAGES.has(block.lang);
      const sourceFile = ts.createSourceFile(
        isJsx ? "snippet.tsx" : "snippet.ts",
        block.code,
        ts.ScriptTarget.Latest,
        true,
        isJsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );

      const parseDiagnostics =
        /** @type {ts.DiagnosticWithLocation[] | undefined} */ (
          /** @type {unknown} */ (sourceFile).parseDiagnostics
        ) ?? [];

      if (parseDiagnostics.length > 0) {
        for (const diagnostic of parseDiagnostics) {
          const pos = sourceFile.getLineAndCharacterOfPosition(
            diagnostic.start ?? 0,
          );
          const lineNumber = block.startLine + 1 + pos.line;
          const message = ts.flattenDiagnosticMessageText(
            diagnostic.messageText,
            " ",
          );
          errors.push(`${relFilePath}:${lineNumber}: [ts-syntax] ${message}`);
        }
        continue;
      }

      /** @param {ts.Node} node */
      const visit = (node) => {
        if (
          ts.isImportDeclaration(node) &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          const pos = sourceFile.getLineAndCharacterOfPosition(
            node.moduleSpecifier.getStart(sourceFile),
          );
          validateModuleSpecifier({
            specifier: node.moduleSpecifier.text,
            location: `${relFilePath}:${block.startLine + 1 + pos.line}`,
            importClause: node.importClause,
            exportCatalog,
            hasEslintVerifier: eslintVerify !== null,
            errors,
          });
        } else if (
          ts.isExportDeclaration(node) &&
          node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          const pos = sourceFile.getLineAndCharacterOfPosition(
            node.moduleSpecifier.getStart(sourceFile),
          );
          validateModuleSpecifier({
            specifier: node.moduleSpecifier.text,
            location: `${relFilePath}:${block.startLine + 1 + pos.line}`,
            exportClause: node.exportClause,
            exportCatalog,
            hasEslintVerifier: eslintVerify !== null,
            errors,
          });
        } else if (
          ts.isImportTypeNode(node) &&
          ts.isLiteralTypeNode(node.argument) &&
          ts.isStringLiteral(node.argument.literal)
        ) {
          const spec = node.argument.literal.text;
          const pos = sourceFile.getLineAndCharacterOfPosition(
            node.argument.getStart(sourceFile),
          );
          const location = `${relFilePath}:${block.startLine + 1 + pos.line}`;
          validateModuleSpecifier({
            specifier: spec,
            location,
            exportCatalog,
            hasEslintVerifier: eslintVerify !== null,
            errors,
          });
          if (
            exportCatalog.hasPackagesDir &&
            spec.startsWith("@nest-boot/") &&
            node.qualifier &&
            exportCatalog.tsExports.has(spec)
          ) {
            const rootIdent = ts.isQualifiedName(node.qualifier)
              ? node.qualifier.left.getText(sourceFile).split(".")[0]
              : node.qualifier.text;
            const exportedNames = exportCatalog.tsExports.get(spec);
            if (rootIdent && exportedNames && !exportedNames.has(rootIdent)) {
              errors.push(
                `${location}: symbol "${rootIdent}" is not exported from "${spec}"`,
              );
            }
          }
        } else if (ts.isCallExpression(node)) {
          const firstArg = node.arguments[0];
          if (
            (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
              (ts.isIdentifier(node.expression) &&
                node.expression.text === "require")) &&
            firstArg &&
            ts.isStringLiteralLike(firstArg)
          ) {
            const pos = sourceFile.getLineAndCharacterOfPosition(
              firstArg.getStart(sourceFile),
            );
            validateModuleSpecifier({
              specifier: firstArg.text,
              location: `${relFilePath}:${block.startLine + 1 + pos.line}`,
              exportCatalog,
              hasEslintVerifier: eslintVerify !== null,
              errors,
            });
          }

          if (ts.isPropertyAccessExpression(node.expression)) {
            const methodName = node.expression.name.text;
            const receiverText = node.expression.expression.getText(sourceFile);
            if (/(?:^|\.|[a-z0-9_])logger$/i.test(receiverText)) {
              const pos = sourceFile.getLineAndCharacterOfPosition(
                node.getStart(sourceFile),
              );
              const location = `${relFilePath}:${block.startLine + 1 + pos.line}`;
              if (methodName === "info") {
                errors.push(
                  `${location}: [logger-method] Logger implements NestJS LoggerService; call ${receiverText}.log(...) instead of ${receiverText}.info(...)`,
                );
              } else if (
                LOGGER_LEVEL_METHODS.has(methodName) &&
                node.arguments.length >= 2 &&
                firstArg &&
                ts.isObjectLiteralExpression(firstArg)
              ) {
                errors.push(
                  `${location}: [logger-argument-order] Pass the message string first and structured bindings second: ${receiverText}.${methodName}("message", { ... })`,
                );
              }
            }
          }
        }

        ts.forEachChild(node, visit);
      };

      visit(sourceFile);

      if (eslintVerify) {
        const lintMessages = eslintVerify(block.code, isJsx);
        for (const msg of lintMessages) {
          const lineNumber = block.startLine + msg.line;
          const ruleLabel = msg.ruleId ?? "eslint";
          errors.push(
            `${relFilePath}:${lineNumber}: [${ruleLabel}] ${msg.message}`,
          );
        }
      }
    }
  }

  return {
    filesScanned: allFiles.length,
    snippetsChecked,
  };
}

/**
 * CLI entrypoint for standalone snippet & docs parity validation.
 * @param {string[]} argv - CLI arguments.
 * @returns {Promise<number>} Process exit code.
 */
export async function main(argv) {
  let repoRoot = process.cwd();
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--repo") {
      const next = argv[index + 1];
      if (!next) {
        console.error("[ERROR] --repo requires a directory argument");
        return 1;
      }
      repoRoot = resolve(next);
      index += 1;
    } else {
      console.error(`[ERROR] Unknown argument: ${argv[index]}`);
      return 1;
    }
  }

  /** @type {string[]} */
  const errors = [];
  const { filesScanned, snippetsChecked } = await validateRepositorySnippets(
    repoRoot,
    errors,
  );

  for (const error of errors) {
    console.error(`[ERROR] ${error}`);
  }

  if (errors.length > 0) {
    console.error(
      `Snippet validation failed: ${filesScanned} files, ${snippetsChecked} snippets, ${errors.length} errors`,
    );
    return 1;
  }

  console.log(
    `Snippet validation passed: ${filesScanned} files, ${snippetsChecked} TypeScript/JavaScript snippets verified`,
  );
  return 0;
}

if (isMainModule(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(
        `[ERROR] ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    },
  );
}
