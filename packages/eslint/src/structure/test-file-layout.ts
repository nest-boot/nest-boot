import { statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

import type { TSESLint } from "@typescript-eslint/utils";

/** Diagnostic message IDs reported by the `test-layout/file-layout` rule. */
export type TestFileLayoutMessageId =
  | "e2eSpecSuffix"
  | "typeTestSuffix"
  | "testSuffix"
  | "typeTestDirectory"
  | "testDirectory"
  | "missingTypeTestImplementation"
  | "missingUnitImplementation";

const implementationExtensions = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
] as const;

/**
 * Checks whether `filePath` exists and is a regular file.
 * @param filePath - Absolute file path to inspect.
 * @returns `true` when `filePath` is an existing regular file.
 */
function isRegularFile(filePath: string): boolean {
  return statSync(filePath, { throwIfNoEntry: false })?.isFile() === true;
}

/**
 * Checks whether an adjacent implementation file shares the test stem.
 * @param stem - File path without its test suffix and extension.
 * @returns `true` when a matching implementation file exists alongside the test.
 */
function hasAdjacentImplementation(stem: string): boolean {
  return implementationExtensions.some((extension) =>
    isRegularFile(`${stem}${extension}`),
  );
}

/**
 * Resolves the owning package root for a linted test file.
 * @param cwd - ESLint working directory.
 * @param physicalFilename - Resolved absolute path of the linted file.
 * @returns Absolute path of the owning package root.
 */
function resolveTestProjectRoot(cwd: string, physicalFilename: string): string {
  const resolvedCwd = resolve(cwd);
  const chain: string[] = [];
  let current = dirname(physicalFilename);

  for (;;) {
    chain.push(current);
    const parent = dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  const cwdIndex = chain.indexOf(resolvedCwd);
  const searchBound = cwdIndex === -1 ? chain.length : cwdIndex + 1;

  for (let index = 0; index < chain.length; index++) {
    const candidate = chain[index];
    if (!candidate) {
      continue;
    }

    const hasPackageJson = isRegularFile(join(candidate, "package.json"));
    const isCandidate =
      index < searchBound
        ? hasPackageJson || index === cwdIndex
        : hasPackageJson;
    if (!isCandidate) {
      continue;
    }

    // Do not let fixture packages or nested `test/` directories shadow the owning package root.
    const shadowedByOuterTest = chain.slice(index + 1).some((outer, offset) => {
      const outerIndex = index + 1 + offset;
      const isOuterRoot =
        outerIndex === cwdIndex || isRegularFile(join(outer, "package.json"));
      if (!isOuterRoot) {
        return false;
      }
      const relPosix = relative(outer, candidate).split(sep).join("/");
      return relPosix === "test" || relPosix.startsWith("test/");
    });

    if (!shadowedByOuterTest) {
      return candidate;
    }
  }

  return resolvedCwd;
}

/**
 * Enforces Nest Boot test file naming (`*.spec.*` and `*.spec-d.*`),
 * `test/{integration,e2e}/` placement, and adjacent implementation stems for co-located unit and type tests.
 */
export const testFileLayout: TSESLint.RuleModule<TestFileLayoutMessageId> = {
  meta: {
    type: "problem",
    defaultOptions: [],
    schema: [],
    messages: {
      e2eSpecSuffix: "Use test/e2e/**/*.spec.* instead of *.e2e-spec.*.",
      typeTestSuffix: "Use the *.spec-d.* naming convention for type tests.",
      testSuffix: "Use the *.spec.* naming convention instead of *.test.*.",
      typeTestDirectory:
        "Place type tests under test/ in test/integration/ or test/e2e/.",
      testDirectory:
        "Place tests under test/ in test/integration/ or test/e2e/.",
      missingTypeTestImplementation:
        "Co-located type tests must share the filename stem of an adjacent implementation file.",
      missingUnitImplementation:
        "Co-located unit tests must share the filename stem of an adjacent implementation file.",
    },
  },
  create(context) {
    if (
      context.physicalFilename === "<input>" ||
      context.physicalFilename === "<text>"
    ) {
      return {};
    }

    const physicalFilename = resolve(context.cwd, context.physicalFilename);
    const entryName = basename(physicalFilename);

    return {
      Program(node) {
        if (/\.e2e-spec\.[cm]?[jt]sx?$/.test(entryName)) {
          context.report({ node, messageId: "e2eSpecSuffix" });
          return;
        }

        if (/\.(?:type-test|test-d)\.[cm]?[jt]sx?$/.test(entryName)) {
          context.report({ node, messageId: "typeTestSuffix" });
          return;
        }

        if (/\.test\.[cm]?[jt]sx?$/.test(entryName)) {
          context.report({ node, messageId: "testSuffix" });
          return;
        }

        const isTypeTest = /\.spec-d\.[cm]?[jt]sx?$/.test(entryName);
        const isSpec = !isTypeTest && /\.spec\.[cm]?[jt]sx?$/.test(entryName);
        if (!isTypeTest && !isSpec) {
          return;
        }

        const projectRoot = resolveTestProjectRoot(
          context.cwd,
          physicalFilename,
        );
        const relPosix = relative(projectRoot, physicalFilename)
          .split(sep)
          .join("/");

        if (relPosix.startsWith("test/")) {
          if (
            !relPosix.startsWith("test/integration/") &&
            !relPosix.startsWith("test/e2e/")
          ) {
            context.report({
              node,
              messageId: isTypeTest ? "typeTestDirectory" : "testDirectory",
            });
          }
          return;
        }

        const stem = physicalFilename.replace(
          isTypeTest ? /\.spec-d\.[cm]?[jt]sx?$/ : /\.spec\.[cm]?[jt]sx?$/,
          "",
        );
        if (!hasAdjacentImplementation(stem)) {
          context.report({
            node,
            messageId: isTypeTest
              ? "missingTypeTestImplementation"
              : "missingUnitImplementation",
          });
        }
      },
    };
  },
};
