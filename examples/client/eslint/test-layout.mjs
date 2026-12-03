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
  const searchBound = cwdIndex === -1 ? chain.length : cwdIndex + 1;

  for (let index = 0; index < chain.length; index++) {
    const candidate = chain[index];
    const hasMarker = hasProjectRootMarker(candidate);
    const isCandidate =
      index < searchBound ? hasMarker || index === cwdIndex : hasMarker;
    if (!isCandidate) {
      continue;
    }

    const shadowedByOuterTest = chain
      .slice(index + 1)
      .some((outer, offset) => {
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
  },
};
