#!/usr/bin/env node
/**
 * Regenerates or checks the generated AI Agent Skills table in root README.md
 * from `.agents/skills/<name>/SKILL.md` YAML frontmatter.
 */
import {
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const START_MARKER = "<!-- BEGIN GENERATED SKILLS -->";
export const END_MARKER = "<!-- END GENERATED SKILLS -->";

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/**
 * Unquotes a single-line YAML scalar string.
 * @param {string} raw - Raw scalar text.
 * @param {string} filePath - File path for error messages.
 * @returns {string} Parsed scalar value.
 */
function parseScalar(raw, filePath) {
  if (raw.startsWith('"')) {
    if (!raw.endsWith('"') || raw.length < 2) {
      throw new Error(`${filePath}: unterminated double-quoted YAML string`);
    }
    return JSON.parse(raw);
  }
  if (raw.startsWith("'")) {
    if (!raw.endsWith("'") || raw.length < 2) {
      throw new Error(`${filePath}: unterminated single-quoted YAML string`);
    }
    return raw.slice(1, -1).replaceAll("''", "'");
  }
  return raw;
}

/**
 * Parses simple YAML frontmatter mappings (single-line scalars, block scalars `>`/`>-`/`|`/`|-`, and nested string maps).
 * @param {string} skillMdPath - Absolute path to `SKILL.md`.
 * @returns {{ frontmatter: Record<string, unknown>, bodyStartLine: number, lines: string[] }} Parsed metadata.
 */
export function readFrontmatter(skillMdPath) {
  const content = readFileSync(skillMdPath, "utf8");
  const match = FRONTMATTER_PATTERN.exec(content);
  if (!match) {
    throw new Error(`${skillMdPath}: invalid or missing YAML frontmatter`);
  }

  const yamlLines = match[1].split(/\r?\n/);
  /** @type {Record<string, unknown>} */
  const frontmatter = {};
  let index = 0;

  while (index < yamlLines.length) {
    const line = yamlLines[index];
    if (!line.trim() || line.trimStart().startsWith("#")) {
      index += 1;
      continue;
    }
    const keyMatch = /^([A-Za-z0-9_-]+):(?:\s*(.*))?$/.exec(line);
    if (!keyMatch) {
      throw new Error(
        `${skillMdPath}: unsupported YAML frontmatter syntax at line ${index + 2}: ${line}`,
      );
    }
    const key = keyMatch[1];
    const rest = (keyMatch[2] ?? "").trim();
    if (Object.hasOwn(frontmatter, key)) {
      throw new Error(`${skillMdPath}: duplicate frontmatter key "${key}"`);
    }

    if (rest === ">" || rest === ">-" || rest === "|" || rest === "|-") {
      const folded = rest.startsWith(">");
      const blockLines = [];
      index += 1;
      while (index < yamlLines.length) {
        const nextLine = yamlLines[index];
        if (nextLine.trim() === "") {
          blockLines.push("");
          index += 1;
          continue;
        }
        if (!/^\s+/.test(nextLine)) {
          break;
        }
        blockLines.push(nextLine.replace(/^\s{2}/, "").trimEnd());
        index += 1;
      }
      const joined = folded
        ? blockLines
            .join("\n")
            .split(/\n{2,}/)
            .map((paragraph) => paragraph.replaceAll("\n", " ").trim())
            .join("\n\n")
        : blockLines.join("\n");
      frontmatter[key] = rest.endsWith("-") ? joined.trimEnd() : joined;
      continue;
    }

    if (rest === "") {
      /** @type {Record<string, string>} */
      const nested = {};
      index += 1;
      while (index < yamlLines.length) {
        const nextLine = yamlLines[index];
        if (!nextLine.trim() || nextLine.trimStart().startsWith("#")) {
          index += 1;
          continue;
        }
        if (!/^\s+/.test(nextLine)) {
          break;
        }
        const subMatch = /^\s+([A-Za-z0-9_-]+):\s*(.+)$/.exec(nextLine);
        if (!subMatch) {
          throw new Error(
            `${skillMdPath}: unsupported nested YAML frontmatter line: ${nextLine}`,
          );
        }
        nested[subMatch[1]] = parseScalar(subMatch[2].trim(), skillMdPath);
        index += 1;
      }
      frontmatter[key] = nested;
      continue;
    }

    frontmatter[key] = parseScalar(rest, skillMdPath);
    index += 1;
  }

  const lines = content.split(/\r?\n/);
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return {
    frontmatter,
    bodyStartLine: yamlLines.length + 2,
    lines,
  };
}

/**
 * Collects sorted skill metadata from `.agents/skills`.
 * @param {string} repoRoot - Repository root path.
 * @returns {Array<{ name: string, description: string, directory: string, frontmatter: Record<string, unknown>, lines: string[] }>} Collected skills.
 */
export function collectSkills(repoRoot) {
  const skillsRoot = join(repoRoot, ".agents", "skills");
  let entries;
  try {
    entries = readdirSync(skillsRoot);
  } catch {
    throw new Error(`${skillsRoot}: skills directory not found`);
  }

  const directories = entries
    .map((entry) => join(skillsRoot, entry))
    .filter((fullPath) => statSync(fullPath).isDirectory())
    .sort((a, b) => a.localeCompare(b));

  if (directories.length === 0) {
    throw new Error(`${skillsRoot}: no skill directories found`);
  }

  const seenNames = new Set();
  return directories.map((directory) => {
    const dirName = directory.split(/[/\\]/).at(-1) ?? "";
    const skillMdPath = join(directory, "SKILL.md");
    let stat;
    try {
      stat = statSync(skillMdPath);
    } catch {
      throw new Error(`${directory}: SKILL.md not found`);
    }
    if (!stat.isFile()) {
      throw new Error(`${directory}: SKILL.md is not a file`);
    }

    const { frontmatter, lines } = readFrontmatter(skillMdPath);
    const name = frontmatter.name;
    const description = frontmatter.description;

    if (typeof name !== "string" || !name.trim()) {
      throw new Error(`${skillMdPath}: "name" must be a non-empty string`);
    }
    if (name !== dirName) {
      throw new Error(
        `${skillMdPath}: frontmatter name "${name}" does not match directory "${dirName}"`,
      );
    }
    if (typeof description !== "string" || !description.trim()) {
      throw new Error(
        `${skillMdPath}: "description" must be a non-empty string`,
      );
    }
    if (seenNames.has(name)) {
      throw new Error(`Duplicate skill name "${name}"`);
    }
    seenNames.add(name);

    return {
      name,
      description: description.trim(),
      directory,
      frontmatter,
      lines,
    };
  });
}

/**
 * Escapes whitespace and pipes for a single Markdown table cell.
 * @param {string} value - Raw text.
 * @returns {string} Escaped single-line cell value.
 */
export function escapeCell(value) {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

/**
 * Renders the generated Markdown table block.
 * @param {Array<{ name: string, description: string }>} skills - Collected skills.
 * @returns {string} Markdown block including start and end markers.
 */
export function renderTable(skills) {
  const lines = [
    START_MARKER,
    "",
    "| Skill | Description |",
    "| --- | --- |",
    ...skills.map(
      (skill) =>
        `| [${skill.name}](.agents/skills/${skill.name}/) | ${escapeCell(skill.description)} |`,
    ),
    "",
    END_MARKER,
  ];
  return lines.join("\n");
}

/**
 * Replaces the generated skills section inside README content.
 * @param {string} readme - Original README content.
 * @param {string} table - Rendered table block.
 * @returns {string} Updated README content.
 */
export function replaceGeneratedTable(readme, table) {
  const startCount = readme.split(START_MARKER).length - 1;
  const endCount = readme.split(END_MARKER).length - 1;
  if (startCount !== 1 || endCount !== 1) {
    throw new Error(
      `README.md must contain exactly one ${START_MARKER} and one ${END_MARKER}`,
    );
  }
  const startIndex = readme.indexOf(START_MARKER);
  const endIndex = readme.indexOf(END_MARKER);
  if (startIndex > endIndex) {
    throw new Error("README.md generated skills markers are in the wrong order");
  }
  return (
    readme.slice(0, startIndex) +
    table +
    readme.slice(endIndex + END_MARKER.length)
  );
}

/**
 * Formats Markdown with Prettier when available in the workspace.
 * @param {string} content - Markdown content.
 * @param {string} filepath - Target file path.
 * @returns {Promise<string>} Formatted Markdown content.
 */
export async function formatMarkdown(content, filepath) {
  try {
    const prettierModule = await import("prettier");
    const prettier = prettierModule.default ?? prettierModule;
    const config = (await prettier.resolveConfig(filepath)) ?? {};
    return await prettier.format(content, { ...config, filepath });
  } catch {
    return content;
  }
}

/**
 * CLI entrypoint for updating or checking root README.md.
 * @param {string[]} argv - Command-line arguments.
 * @returns {Promise<number>} Process exit code.
 */
export async function runCli(argv) {
  let repoRoot = process.cwd();
  let checkOnly = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") {
      checkOnly = true;
    } else if (arg === "--repo") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("--repo requires a directory argument");
      }
      repoRoot = resolve(next);
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const readmePath = join(repoRoot, "README.md");
  const original = readFileSync(readmePath, "utf8");
  const skills = collectSkills(repoRoot);
  const replaced = replaceGeneratedTable(original, renderTable(skills));
  const formatted = await formatMarkdown(replaced, readmePath);

  if (checkOnly) {
    if (formatted !== original) {
      console.error(
        "README.md skill table is out of date. Run `pnpm skills:readme` to update.",
      );
      return 1;
    }
    console.log("README.md skill table is up to date.");
    return 0;
  }

  if (formatted === original) {
    console.log("README.md skill table is already up to date.");
    return 0;
  }

  writeFileSync(readmePath, formatted, "utf8");
  console.log(`Updated ${readmePath}`);
  return 0;
}

/**
 * Checks whether a module is the Node CLI entrypoint, resolving symlinks safely.
 * @param {string} metaUrl - The module's `import.meta.url`.
 * @returns {boolean} True when executed directly as the main script.
 */
export function isMainModule(metaUrl) {
  if (!process.argv[1]) {
    return false;
  }
  const modulePath = fileURLToPath(metaUrl);
  try {
    return realpathSync(process.argv[1]) === realpathSync(modulePath);
  } catch {
    return resolve(process.argv[1]) === resolve(modulePath);
  }
}

if (isMainModule(import.meta.url)) {
  runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`[ERROR] ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    },
  );
}
