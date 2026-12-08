import { statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";
import type { SourceCode } from "@typescript-eslint/utils/ts-eslint";

import { createRule } from "../utils/createRule.js";
import { getImportedName } from "../utils/imports.js";

/** Rule options for `nest-boot/test-layout`. */
export interface TestLayoutOptions {
  testDirectories?: string[];
}

/** Diagnostic message IDs reported by the `nest-boot/test-layout` rule. */
export type TestLayoutMessageId =
  | "e2eSpecSuffix"
  | "typeTestSuffix"
  | "testSuffix"
  | "typeTestDirectory"
  | "testDirectory"
  | "missingTypeTestImplementation"
  | "missingUnitImplementation"
  | "missingSpecSuffix"
  | "missingTypeTestSuffix";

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

const suiteOrTestNames = new Set(["describe", "it", "test", "suite"]);

const testModifiers = new Set([
  "only",
  "skip",
  "todo",
  "concurrent",
  "sequential",
  "shuffle",
  "fails",
  "each",
  "for",
  "skipIf",
  "runIf",
]);

/**
 * Checks whether `filePath` exists and is a regular file.
 * @param filePath - Absolute file path to inspect.
 * @returns `true` when `filePath` is an existing regular file.
 */
function isRegularFile(filePath: string): boolean {
  return statSync(filePath, { throwIfNoEntry: false })?.isFile() === true;
}

/**
 * Checks whether an exact candidate stem has an adjacent implementation file.
 * @param candidateStem - File path without test suffix and extension.
 * @returns `true` when an implementation file exists for `candidateStem`.
 */
function hasExactImplementation(candidateStem: string): boolean {
  return implementationExtensions.some((extension) =>
    isRegularFile(`${candidateStem}${extension}`),
  );
}

const topicSegmentPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Checks whether an adjacent implementation file matches `stem` directly or via a single kebab-case topic suffix.
 * @param stem - File path without its test suffix and extension.
 * @returns `true` when a matching implementation file exists alongside the test.
 */
function hasAdjacentImplementation(stem: string): boolean {
  if (hasExactImplementation(stem)) {
    return true;
  }

  const directory = dirname(stem);
  const name = basename(stem);
  const segments = name.split(".");
  const minSegments = segments[0] === "" ? 2 : 1;
  if (
    segments.length <= minSegments ||
    segments.slice(minSegments - 1).some((segment) => segment.length === 0)
  ) {
    return false;
  }

  const topic = segments[segments.length - 1];
  if (!topic || !topicSegmentPattern.test(topic)) {
    return false;
  }

  return hasExactImplementation(
    join(directory, segments.slice(0, -1).join(".")),
  );
}

/**
 * Formats allowed `test/` subdirectories for diagnostic messages.
 * @param directories - Configured subdirectory names under `test/`.
 * @returns Human-readable directory list.
 */
function formatAllowedTestDirectories(directories: readonly string[]): string {
  const paths = directories.map((directory) => `test/${directory}/`);
  if (paths.length === 1) {
    return paths[0];
  }
  if (paths.length === 2) {
    return `${paths[0]} or ${paths[1]}`;
  }
  const last = paths[paths.length - 1];
  return `${paths.slice(0, -1).join(", ")}, or ${last}`;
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

  for (const [index, candidate] of chain.entries()) {
    if (!isRegularFile(join(candidate, "package.json"))) {
      continue;
    }

    // Do not let fixture packages or nested `test/` directories shadow the owning package root.
    const shadowedByOuterTest = chain.slice(index + 1).some((outer, offset) => {
      const outerIndex = index + 1 + offset;
      if (
        outerIndex !== cwdIndex &&
        !isRegularFile(join(outer, "package.json"))
      ) {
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
 * Determines whether a call expression registers a Vitest suite or test case.
 * @param source - ESLint source code helper for scope and import lookup.
 * @param call - Call expression AST node to inspect.
 * @returns `true` when calling a Vitest suite or test registration API.
 */
function isTestRegistrationCall(
  source: Readonly<SourceCode>,
  call: TSESTree.CallExpression,
): boolean {
  let target: TSESTree.Node = call.callee;

  for (;;) {
    const imported = getImportedName(source, "vitest", target);
    if (imported !== null && suiteOrTestNames.has(imported)) {
      return true;
    }
    if (
      target.type === AST_NODE_TYPES.CallExpression &&
      target.callee.type === AST_NODE_TYPES.MemberExpression
    ) {
      target = target.callee;
      continue;
    }
    if (
      target.type === AST_NODE_TYPES.TaggedTemplateExpression &&
      target.tag.type === AST_NODE_TYPES.MemberExpression
    ) {
      target = target.tag;
      continue;
    }
    if (
      target.type === AST_NODE_TYPES.MemberExpression &&
      !target.computed &&
      target.property.type === AST_NODE_TYPES.Identifier &&
      testModifiers.has(target.property.name)
    ) {
      target = target.object;
      continue;
    }
    return false;
  }
}

export default createRule<[TestLayoutOptions], TestLayoutMessageId>({
  name: "test-layout",
  meta: {
    type: "problem",
    defaultOptions: [{}],
    docs: {
      description:
        "enforce test and type-test file naming, test/ directory placement, and adjacent implementation stems",
      recommended: true,
    },
    schema: [
      {
        type: "object",
        properties: {
          testDirectories: {
            type: "array",
            description:
              "Subdirectories allowed directly under test/ for non-colocated test and type-test files.",
            items: {
              type: "string",
              pattern: "^[^/\\\\]+$",
            },
            minItems: 1,
            uniqueItems: true,
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      e2eSpecSuffix: "Use test/e2e/**/*.spec.* instead of *.e2e-spec.*.",
      typeTestSuffix: "Use the *.spec-d.* naming convention for type tests.",
      testSuffix: "Use the *.spec.* naming convention instead of *.test.*.",
      typeTestDirectory:
        "Place type tests under test/ in {{allowedDirectories}}.",
      testDirectory: "Place tests under test/ in {{allowedDirectories}}.",
      missingTypeTestImplementation:
        "Co-located type tests must share the filename stem of an adjacent implementation file.",
      missingUnitImplementation:
        "Co-located unit tests must share the filename stem of an adjacent implementation file.",
      missingSpecSuffix:
        "Use the *.spec.* naming convention for files containing tests.",
      missingTypeTestSuffix:
        "Use the *.spec-d.* naming convention for files containing type tests.",
    },
  },
  create(context, [{ testDirectories = ["integration", "e2e"] }]) {
    if (
      context.physicalFilename === "<input>" ||
      context.physicalFilename === "<text>"
    ) {
      return {};
    }

    const physicalFilename = resolve(context.cwd, context.physicalFilename);
    const entryName = basename(physicalFilename);

    if (/\.e2e-spec\.[cm]?[jt]sx?$/.test(entryName)) {
      return {
        Program(node) {
          context.report({ node, messageId: "e2eSpecSuffix" });
        },
      };
    }

    if (/\.(?:type-test|test-d)\.[cm]?[jt]sx?$/.test(entryName)) {
      return {
        Program(node) {
          context.report({ node, messageId: "typeTestSuffix" });
        },
      };
    }

    if (/\.test\.[cm]?[jt]sx?$/.test(entryName)) {
      return {
        Program(node) {
          context.report({ node, messageId: "testSuffix" });
        },
      };
    }

    const isTypeTest = /\.spec-d\.[cm]?[jt]sx?$/.test(entryName);
    const isSpec = !isTypeTest && /\.spec\.[cm]?[jt]sx?$/.test(entryName);
    if (isTypeTest || isSpec) {
      return {
        Program(node) {
          const projectRoot = resolveTestProjectRoot(
            context.cwd,
            physicalFilename,
          );
          const relPosix = relative(projectRoot, physicalFilename)
            .split(sep)
            .join("/");

          if (relPosix.startsWith("test/")) {
            const inAllowedDirectory = testDirectories.some((directory) =>
              relPosix.startsWith(`test/${directory}/`),
            );
            if (!inAllowedDirectory) {
              context.report({
                node,
                messageId: isTypeTest ? "typeTestDirectory" : "testDirectory",
                data: {
                  allowedDirectories:
                    formatAllowedTestDirectories(testDirectories),
                },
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
    }

    if (
      /\.d\.[cm]?ts$/.test(entryName) ||
      /\.(?:bench|benchmark)\.[cm]?[jt]sx?$/.test(entryName)
    ) {
      return {};
    }

    let reported = false;

    return {
      Program(node) {
        for (const statement of node.body) {
          if (
            statement.type === AST_NODE_TYPES.ExpressionStatement &&
            statement.expression.type === AST_NODE_TYPES.CallExpression &&
            isTestRegistrationCall(context.sourceCode, statement.expression)
          ) {
            context.report({
              node: statement,
              messageId: "missingSpecSuffix",
            });
            reported = true;
            break;
          }
        }
      },
      CallExpression(node) {
        if (reported) {
          return;
        }
        const imported = getImportedName(
          context.sourceCode,
          "vitest",
          node.callee,
        );
        if (imported === "expectTypeOf" || imported === "assertType") {
          context.report({ node, messageId: "missingTypeTestSuffix" });
          reported = true;
        }
      },
    };
  },
});
