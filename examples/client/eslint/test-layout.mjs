import { statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

const configExtensions = ["ts", "mts", "cts", "js", "mjs", "cjs"];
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
];

const testPackages = new Set(["vitest", "@playwright/test"]);
const suiteOrTestNames = new Set(["describe", "it", "test", "suite", "bench"]);
const typeAssertionNames = new Set(["expectTypeOf", "assertType"]);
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

function isRegularFile(filePath) {
  return statSync(filePath, { throwIfNoEntry: false })?.isFile() === true;
}

function hasAdjacentImplementation(stem) {
  return implementationExtensions.some((extension) =>
    isRegularFile(`${stem}${extension}`),
  );
}

function hasProjectRootMarker(directory) {
  if (isRegularFile(join(directory, "package.json"))) {
    return true;
  }

  return configExtensions.some((extension) =>
    isRegularFile(join(directory, `playwright.config.${extension}`)),
  );
}

function resolveClientProjectRoot(cwd, physicalFilename) {
  const resolvedCwd = resolve(cwd);
  const chain = [];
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
    if (!hasProjectRootMarker(candidate)) {
      continue;
    }

    const shadowedByOuterTest = chain.slice(index + 1).some((outer, offset) => {
      const outerIndex = index + 1 + offset;
      const isOuterRoot =
        outerIndex === cwdIndex || hasProjectRootMarker(outer);
      if (!isOuterRoot) {
        return false;
      }
      const relPosix = relative(outer, candidate).split(sep).join("/");
      return (
        relPosix === "test" ||
        relPosix.startsWith("test/") ||
        relPosix === "e2e" ||
        relPosix.startsWith("e2e/")
      );
    });

    if (!shadowedByOuterTest) {
      return candidate;
    }
  }

  return resolvedCwd;
}

function resolveScopeVariable(source, identifier) {
  for (let scope = source.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable;
    }
  }
  return null;
}

function getImportedTestApiName(source, node) {
  let identifier;
  let member = null;

  if (node.type === "Identifier") {
    identifier = node;
  } else if (
    node.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    !node.computed &&
    node.property.type === "Identifier"
  ) {
    identifier = node.object;
    member = node.property.name;
  } else {
    return null;
  }

  const variable = resolveScopeVariable(source, identifier);
  if (!variable || variable.defs.length === 0) {
    return member === null ? identifier.name : null;
  }

  for (const def of variable.defs) {
    if (
      def.type !== "ImportBinding" ||
      def.parent?.type !== "ImportDeclaration" ||
      !testPackages.has(def.parent.source.value)
    ) {
      continue;
    }
    if (member === null && def.node.type === "ImportSpecifier") {
      return def.node.imported.name ?? def.node.imported.value;
    }
    if (member !== null && def.node.type === "ImportNamespaceSpecifier") {
      return member;
    }
  }

  return null;
}

function isTestRegistrationCall(source, call) {
  let target = call.callee;

  for (;;) {
    const imported = getImportedTestApiName(source, target);
    if (imported !== null && suiteOrTestNames.has(imported)) {
      return true;
    }
    if (
      target.type === "CallExpression" &&
      target.callee.type === "MemberExpression"
    ) {
      target = target.callee;
      continue;
    }
    if (
      target.type === "MemberExpression" &&
      !target.computed &&
      target.property.type === "Identifier" &&
      testModifiers.has(target.property.name)
    ) {
      target = target.object;
      continue;
    }
    return false;
  }
}

export default {
  meta: {
    type: "problem",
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
      missingSpecSuffix:
        "Use the *.spec.* naming convention for files containing tests.",
      missingTypeTestSuffix:
        "Use the *.spec-d.* naming convention for files containing type tests.",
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
          const projectRoot = resolveClientProjectRoot(
            context.cwd,
            physicalFilename,
          );
          const relPosix = relative(projectRoot, physicalFilename)
            .split(sep)
            .join("/");

          if (isSpec && relPosix.startsWith("e2e/")) {
            return;
          }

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
    }

    if (/\.d\.[cm]?ts$/.test(entryName)) {
      return {};
    }

    let reported = false;

    return {
      Program(node) {
        for (const statement of node.body) {
          if (
            statement.type === "ExpressionStatement" &&
            statement.expression.type === "CallExpression" &&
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
        const imported = getImportedTestApiName(
          context.sourceCode,
          node.callee,
        );
        if (imported !== null && typeAssertionNames.has(imported)) {
          context.report({ node, messageId: "missingTypeTestSuffix" });
          reported = true;
        }
      },
    };
  },
};
