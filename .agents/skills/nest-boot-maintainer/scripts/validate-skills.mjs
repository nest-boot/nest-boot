#!/usr/bin/env node
/**
 * Validates all `.agents/skills/*` directories, YAML frontmatter, Markdown links,
 * progressive-disclosure line budgets, `evals/evals.json` schemas, root `README.md` sync,
 * bilingual docs parity, and TypeScript/JavaScript code snippets across skills and docs.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import process from "node:process";

import {
  collectSkills,
  END_MARKER,
  escapeCell,
  formatMarkdown,
  isMainModule,
  renderTable,
  replaceGeneratedTable,
  START_MARKER,
} from "./update-readme.mjs";
import { validateRepositorySnippets } from "./validate-snippets.mjs";

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MARKDOWN_LINK_PATTERN = /!?\[[^\]]*\]\(([^)]+)\)/g;
const AGENTS_MD_MAX_LINES = 120;
const AGENTS_MD_SKILL_LINK_PATTERN =
  /\.agents\/skills\/([a-z0-9-]+)\/SKILL\.md/g;
const ALLOWED_FRONTMATTER_KEYS = new Set([
  "name",
  "description",
  "license",
  "allowed-tools",
  "metadata",
  "compatibility",
]);
const EVAL_TOP_LEVEL_KEYS = new Set(["skill_name", "evals"]);
const EVAL_ITEM_KEYS = new Set([
  "id",
  "prompt",
  "expected_output",
  "files",
  "expectations",
]);

/**
 * Strips fenced code blocks from Markdown before scanning inline links.
 * @param {string} content - Markdown content.
 * @returns {{ stripped: string, fenceCount: number }} Stripped Markdown and fence count.
 */
function stripCodeFences(content) {
  const lines = content.split(/\r?\n/);
  const kept = [];
  let inFence = false;
  let fenceMarker = "";
  let fenceCount = 0;

  for (const line of lines) {
    const match = /^\s*(`{3,}|~{3,})/.exec(line);
    if (match) {
      const marker = match[1][0];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
        fenceCount += 1;
        kept.push("");
        continue;
      }
      if (marker === fenceMarker && /^\s*(`{3,}|~{3,})\s*$/.test(line)) {
        inFence = false;
        fenceMarker = "";
        fenceCount += 1;
        kept.push("");
        continue;
      }
    }
    kept.push(inFence ? "" : line);
  }
  if (inFence) {
    fenceCount += 1;
  }
  return { stripped: kept.join("\n"), fenceCount };
}

/**
 * Checks a Markdown file for unbalanced code fences, trailing whitespace, broken relative links, and line-count limits.
 * @param {string} markdownPath - Absolute path to Markdown file.
 * @param {string[]} errors - Accumulated validation errors.
 * @param {string[]} warnings - Accumulated validation warnings.
 */
function validateMarkdownFile(markdownPath, errors, warnings) {
  const content = readFileSync(markdownPath, "utf8");
  const lines = content.split(/\r?\n/);
  if (lines.at(-1) === "") {
    lines.pop();
  }

  const { stripped, fenceCount } = stripCodeFences(content);
  if (fenceCount % 2 !== 0) {
    errors.push(`${markdownPath}: unbalanced fenced code blocks`);
  }

  for (let i = 0; i < lines.length; i += 1) {
    if (/[ \t]$/.test(lines[i])) {
      errors.push(`${markdownPath}:${i + 1}: trailing whitespace`);
    }
  }

  for (const match of stripped.matchAll(MARKDOWN_LINK_PATTERN)) {
    const rawTarget = match[1].trim();
    const link = rawTarget.split(/\s+/)[0]?.replace(/^<|>$/g, "") ?? "";
    if (!link || link.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(link)) {
      continue;
    }
    const targetPath = link.split("#")[0];
    if (targetPath && !existsSync(resolve(dirname(markdownPath), targetPath))) {
      errors.push(`${markdownPath}: broken relative link "${rawTarget}"`);
    }
  }

  const fileName = markdownPath.split(/[/\\]/).at(-1);
  const parentName = dirname(markdownPath).split(/[/\\]/).at(-1);
  if (fileName === "SKILL.md" && lines.length > 500) {
    errors.push(
      `${markdownPath}: ${lines.length} lines exceeds 500-line SKILL.md limit; split details into references/`,
    );
  }
  if (parentName === "references" && lines.length > 300) {
    if (!/^##\s+(?:Contents|Table of Contents|目录)\s*$/m.test(content)) {
      warnings.push(
        `${markdownPath}: ${lines.length} lines (>300) without a "## Contents" section`,
      );
    }
  }
}

/**
 * Validates `<skillDir>/evals/evals.json`.
 * @param {string} skillDir - Skill directory path.
 * @param {string} skillName - Expected skill name.
 * @param {string[]} errors - Accumulated validation errors.
 * @returns {number} Number of validated eval cases.
 */
function validateEvals(skillDir, skillName, errors) {
  const evalPath = join(skillDir, "evals", "evals.json");
  if (!existsSync(evalPath) || !statSync(evalPath).isFile()) {
    errors.push(`${evalPath}: missing evals/evals.json`);
    return 0;
  }

  let data;
  try {
    data = JSON.parse(readFileSync(evalPath, "utf8"));
  } catch (error) {
    errors.push(
      `${evalPath}: invalid JSON (${error instanceof Error ? error.message : String(error)})`,
    );
    return 0;
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    errors.push(`${evalPath}: top-level JSON value must be an object`);
    return 0;
  }

  for (const key of EVAL_TOP_LEVEL_KEYS) {
    if (!Object.hasOwn(data, key)) {
      errors.push(`${evalPath}: missing top-level field "${key}"`);
    }
  }
  for (const key of Object.keys(data)) {
    if (!EVAL_TOP_LEVEL_KEYS.has(key)) {
      errors.push(`${evalPath}: unexpected top-level field "${key}"`);
    }
  }
  if (data.skill_name !== skillName) {
    errors.push(
      `${evalPath}: skill_name must equal "${skillName}" (got ${JSON.stringify(data.skill_name)})`,
    );
  }

  if (!Array.isArray(data.evals) || data.evals.length < 2) {
    errors.push(
      `${evalPath}: "evals" must contain at least 2 realistic test cases`,
    );
    return 0;
  }

  const seenIds = new Set();
  data.evals.forEach((item, index) => {
    const label = `${evalPath}: evals[${index}]`;
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      errors.push(`${label} must be an object`);
      return;
    }
    for (const key of EVAL_ITEM_KEYS) {
      if (!Object.hasOwn(item, key)) {
        errors.push(`${label} missing field "${key}"`);
      }
    }
    for (const key of Object.keys(item)) {
      if (!EVAL_ITEM_KEYS.has(key)) {
        errors.push(`${label} has unexpected field "${key}"`);
      }
    }
    if (!Number.isInteger(item.id) || item.id < 1) {
      errors.push(`${label}.id must be a positive integer`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${label}.id (${item.id}) must be unique`);
    } else {
      seenIds.add(item.id);
    }

    for (const field of ["prompt", "expected_output"]) {
      if (typeof item[field] !== "string" || !item[field].trim()) {
        errors.push(`${label}.${field} must be a non-empty string`);
      }
    }

    if (!Array.isArray(item.expectations) || item.expectations.length === 0) {
      errors.push(`${label}.expectations must be a non-empty array`);
    } else if (
      !item.expectations.every(
        (entry) => typeof entry === "string" && entry.trim().length > 0,
      )
    ) {
      errors.push(`${label}.expectations must contain only non-empty strings`);
    }

    if (!Array.isArray(item.files)) {
      errors.push(`${label}.files must be an array`);
    } else {
      for (const fileEntry of item.files) {
        if (typeof fileEntry !== "string" || !fileEntry.trim()) {
          errors.push(
            `${label}.files contains invalid entry ${JSON.stringify(fileEntry)}`,
          );
          continue;
        }
        const resolved = resolve(skillDir, fileEntry);
        const rel = relative(skillDir, resolved);
        if (
          isAbsolute(fileEntry) ||
          rel.startsWith("..") ||
          isAbsolute(rel) ||
          !existsSync(resolved) ||
          !statSync(resolved).isFile()
        ) {
          errors.push(
            `${label}.files references missing or unsafe path "${fileEntry}"`,
          );
        }
      }
    }
  });

  return data.evals.length;
}

/**
 * Validates that README.md's generated skills table matches `.agents/skills/*`.
 * @param {string} repoRoot - Repository root path.
 * @param {Array<{ name: string, description: string }>} skills - Collected skills.
 * @param {string[]} errors - Accumulated validation errors.
 */
async function validateReadmeTable(repoRoot, skills, errors) {
  const readmePath = join(repoRoot, "README.md");
  if (!existsSync(readmePath)) {
    errors.push(`${readmePath}: README.md not found`);
    return;
  }

  const original = readFileSync(readmePath, "utf8");
  let replaced;
  try {
    replaced = replaceGeneratedTable(original, renderTable(skills));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    return;
  }

  const expectedFormatted = await formatMarkdown(replaced, readmePath);
  if (expectedFormatted !== original) {
    // Also verify row-level parity in case Prettier isn't installed in a standalone check
    const section = original.slice(
      original.indexOf(START_MARKER) + START_MARKER.length,
      original.indexOf(END_MARKER),
    );
    const dataRows = section
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.startsWith("|") &&
          !line.includes("---") &&
          !line.includes("| Skill"),
      );

    const expectedRows = skills.map(
      (skill) =>
        `[${skill.name}](.agents/skills/${skill.name}/)|${escapeCell(skill.description)}`,
    );
    const actualRows = dataRows.map((row) => {
      const cells = row
        .slice(1, -1)
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim());
      return `${cells[0] ?? ""}|${cells[1] ?? ""}`;
    });

    if (
      expectedFormatted !== replaced ||
      JSON.stringify(actualRows) !== JSON.stringify(expectedRows)
    ) {
      errors.push(
        "README.md generated skills table is out of date. Run `pnpm skills:readme`.",
      );
    }
  }
}

/**
 * Validates root `AGENTS.md` line budget, Markdown integrity, and 1:1 `.agents/skills/<name>/SKILL.md` routing coverage.
 * @param {string} repoRoot - Repository root path.
 * @param {Array<{ name: string }>} skills - Collected skills.
 * @param {string[]} errors - Accumulated validation errors.
 * @param {string[]} warnings - Accumulated validation warnings.
 * @param {Set<string>} [fenceCheckedPaths] - Optional set recording paths whose fences were checked.
 */
export function validateAgentsMd(
  repoRoot,
  skills,
  errors,
  warnings,
  fenceCheckedPaths,
) {
  const agentsMdPath = join(repoRoot, "AGENTS.md");
  const isMonorepo =
    existsSync(join(repoRoot, "packages")) &&
    statSync(join(repoRoot, "packages")).isDirectory();

  if (!existsSync(agentsMdPath) || !statSync(agentsMdPath).isFile()) {
    if (isMonorepo) {
      errors.push(`${agentsMdPath}: AGENTS.md not found`);
    }
    return;
  }

  validateMarkdownFile(agentsMdPath, errors, warnings);
  fenceCheckedPaths?.add(agentsMdPath);

  const content = readFileSync(agentsMdPath, "utf8");
  const lines = content.split(/\r?\n/);
  if (lines.at(-1) === "") {
    lines.pop();
  }
  if (lines.length > AGENTS_MD_MAX_LINES) {
    errors.push(
      `${agentsMdPath}: ${lines.length} lines exceeds ${AGENTS_MD_MAX_LINES}-line routing-map budget; move detailed guides into .agents/skills/*/references/`,
    );
  }

  const { stripped } = stripCodeFences(content);
  const referencedSkills = new Set(
    [...stripped.matchAll(AGENTS_MD_SKILL_LINK_PATTERN)].map((m) => m[1]),
  );
  const actualSkillNames = new Set(skills.map((skill) => skill.name));

  for (const skillName of actualSkillNames) {
    if (!referencedSkills.has(skillName)) {
      errors.push(
        `AGENTS.md is missing a routing link to ".agents/skills/${skillName}/SKILL.md"`,
      );
    }
  }
  for (const referenced of referencedSkills) {
    if (!actualSkillNames.has(referenced)) {
      errors.push(
        `AGENTS.md references unknown skill ".agents/skills/${referenced}/SKILL.md"`,
      );
    }
  }
}

/**
 * Runs complete repository skill validation.
 * @param {string[]} argv - CLI arguments.
 * @returns {Promise<number>} Exit code.
 */
export async function main(argv) {
  let repoRoot = process.cwd();
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--repo") {
      const next = argv[i + 1];
      if (!next) {
        console.error("[ERROR] --repo requires a directory argument");
        return 1;
      }
      repoRoot = resolve(next);
      i += 1;
    } else {
      console.error(`[ERROR] Unknown argument: ${argv[i]}`);
      return 1;
    }
  }

  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  let evalCount = 0;

  let skills;
  try {
    skills = collectSkills(repoRoot);
  } catch (error) {
    console.error(
      `[ERROR] ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }

  /** @type {Set<string>} */
  const fenceCheckedPaths = new Set();

  for (const skill of skills) {
    const skillMdPath = join(skill.directory, "SKILL.md");
    for (const key of Object.keys(skill.frontmatter)) {
      if (!ALLOWED_FRONTMATTER_KEYS.has(key)) {
        errors.push(`${skillMdPath}: unexpected frontmatter key "${key}"`);
      }
    }
    if (!NAME_PATTERN.test(skill.name) || skill.name.length > 64) {
      errors.push(`${skillMdPath}: invalid skill name "${skill.name}"`);
    }
    if (
      skill.description.length > 1024 ||
      skill.description.includes("<") ||
      skill.description.includes(">")
    ) {
      errors.push(
        `${skillMdPath}: description must be <= 1024 chars and must not contain "<" or ">"`,
      );
    }

    validateMarkdownFile(skillMdPath, errors, warnings);
    fenceCheckedPaths.add(skillMdPath);

    const referencesDir = join(skill.directory, "references");
    if (existsSync(referencesDir) && statSync(referencesDir).isDirectory()) {
      const skillContent = readFileSync(skillMdPath, "utf8");
      const refFiles = readdirSync(referencesDir)
        .filter((file) => file.endsWith(".md"))
        .sort();
      for (const refFile of refFiles) {
        const relPath = `references/${refFile}`;
        if (!skillContent.includes(relPath)) {
          errors.push(`${skillMdPath}: unreferenced file "${relPath}"`);
        }
        const refPath = join(referencesDir, refFile);
        validateMarkdownFile(refPath, errors, warnings);
        fenceCheckedPaths.add(refPath);
      }
    }

    evalCount += validateEvals(skill.directory, skill.name, errors);
  }

  await validateReadmeTable(repoRoot, skills, errors);
  validateAgentsMd(repoRoot, skills, errors, warnings, fenceCheckedPaths);
  const { snippetsChecked } = await validateRepositorySnippets(
    repoRoot,
    errors,
    { skipFenceCheckedPaths: fenceCheckedPaths },
  );

  for (const warning of warnings) {
    console.warn(`[WARN] ${warning}`);
  }
  for (const error of errors) {
    console.error(`[ERROR] ${error}`);
  }

  if (errors.length > 0) {
    console.error(
      `Validation failed: ${skills.length} skills, ${evalCount} evals, ${snippetsChecked} snippets, ${errors.length} errors, ${warnings.length} warnings`,
    );
    return 1;
  }

  console.log(
    `Validation passed: ${skills.length} skills, ${evalCount} evals, ${snippetsChecked} snippets, ${warnings.length} warnings`,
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
