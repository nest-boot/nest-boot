import { kebabCase, snakeCase } from "lodash-es";

const MASTRA_ID_RULES = {
  tool: {
    suffix: "Tool",
    format: snakeCase,
  },
  agent: {
    suffix: "Agent",
    format: kebabCase,
  },
  step: {
    suffix: "Step",
    format: kebabCase,
  },
  workflow: {
    suffix: "Workflow",
    format: kebabCase,
  },
} as const;

/**
 * Resolves a Mastra primitive identifier.
 *
 * Returns `explicitId` when provided; otherwise derives the identifier from `className`
 * by stripping the trailing role suffix (`Tool`, `Agent`, `Step`, `Workflow`) and
 * formatting to `snake_case` (for tools) or `kebab-case` (for agents, steps, and workflows),
 * falling back to the full class name when it equals the suffix.
 * @param kind - Mastra primitive kind
 * @param explicitId - Optional user-supplied identifier
 * @param className - Concrete provider class name (`new.target.name`)
 * @returns Resolved Mastra identifier
 */
export function resolveMastraId(
  kind: keyof typeof MASTRA_ID_RULES,
  explicitId: string | undefined,
  className: string,
): string {
  if (explicitId !== undefined) {
    return explicitId;
  }

  const { suffix, format } = MASTRA_ID_RULES[kind];
  const stripped = className.endsWith(suffix)
    ? className.slice(0, -suffix.length)
    : className;

  return format(stripped) || format(className);
}
