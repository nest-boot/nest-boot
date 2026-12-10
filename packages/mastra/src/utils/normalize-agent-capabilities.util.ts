import { isPromise } from "node:util/types";

import type { DynamicArgument } from "@mastra/core/types";

/**
 * Converts an array of Mastra primitives (`Tool`, `Agent`, or `Workflow`) into an `id`-keyed record,
 * rejecting duplicate IDs.
 * @param items - Array of Mastra primitives
 * @param kind - Primitive kind for error reporting
 * @returns Record mapping each `item.id` to its instance
 */
function toIdRecord<TItem extends { id: string }>(
  items: readonly TItem[],
  kind: "tool" | "agent" | "workflow",
): Record<string, TItem> {
  const record = Object.create(null) as Record<string, TItem>;

  for (const item of items) {
    if (Object.hasOwn(record, item.id)) {
      throw new Error(
        `Duplicate Mastra ${kind} id "${item.id}" in agent ${kind}s array.`,
      );
    }
    record[item.id] = item;
  }

  return record;
}

/**
 * Normalizes a `BaseAgentConfig` capability option (`tools`, `agents`, or `workflows`)
 * so static arrays and sync/async factory functions returning arrays are converted into
 * `id`-keyed records expected by `@mastra/core`.
 * @param input - Static or dynamic record/array capability input
 * @param kind - Primitive kind for duplicate-id diagnostics
 * @returns Native Mastra `DynamicArgument<TRecord>` value
 */
export function normalizeAgentCapabilities<
  TRecord extends Record<string, unknown>,
  TItem extends { id: string },
>(
  input: DynamicArgument<TRecord | readonly TItem[]> | undefined,
  kind: "tool" | "agent" | "workflow",
): DynamicArgument<TRecord> | undefined {
  const normalize = (value: TRecord | readonly TItem[]): TRecord =>
    Array.isArray(value)
      ? (toIdRecord(value as readonly TItem[], kind) as unknown as TRecord)
      : (value as TRecord);

  if (typeof input === "function") {
    return (args) => {
      const resolved = input(args);
      return isPromise(resolved)
        ? resolved.then(normalize)
        : normalize(resolved);
    };
  }

  return input !== undefined ? normalize(input) : undefined;
}
