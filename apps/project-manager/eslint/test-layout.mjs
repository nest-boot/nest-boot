import { statSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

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
const suiteOrTestNames = new Set(["describe", "it", "test", "suite"]);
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
  "describe",
  "parallel",
  "serial",
  "fixme",
]);

function isRegularFile(filePath) {
  return statSync(filePath, { throwIfNoEntry: false })?.isFile() === true;
}

function hasExactImplementation(candidateStem) {
  return implementationExtensions.some((extension) =>
    isRegularFile(`${candidateStem}${extension}`),
  );
}

const topicSegmentPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function hasAdjacentImplementation(stem) {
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

function findProjectRoot(cwd, physicalFilename) {
  let current = dirname(physicalFilename);

  for (;;) {
    if (isRegularFile(join(current, "package.json"))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return resolve(cwd);
    }
    current = parent;
  }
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
      target.type === "TaggedTemplateExpression" &&
      target.tag.type === "MemberExpression"
    ) {
      target = target.tag;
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
      e2eSpecSuffix: "Use web/test/e2e/**/*.spec.ts for Playwright tests.",
      typeTestSuffix: "Use the *.spec-d.* naming convention for type tests.",
      testSuffix: "Use the *.spec.* naming convention instead of *.test.*.",
      typeTestDirectory:
        "Place web type tests beside the implementation or in web/test/integration/.",
      testDirectory:
        "Place web integration tests in web/test/integration/ and Playwright tests in web/test/e2e/.",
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
          const projectRoot = findProjectRoot(context.cwd, physicalFilename);
          const relPosix = relative(projectRoot, physicalFilename)
            .split(sep)
            .join("/");

          if (isSpec && relPosix.startsWith("web/test/e2e/")) {
            if (!entryName.endsWith(".spec.ts")) {
              context.report({ node, messageId: "e2eSpecSuffix" });
            }
            return;
          }

          if (relPosix.startsWith("web/test/integration/")) {
            return;
          }

          if (
            relPosix.startsWith("web/test/") ||
            relPosix.startsWith("web/e2e/")
          ) {
            context.report({
              node,
              messageId: isTypeTest ? "typeTestDirectory" : "testDirectory",
            });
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
