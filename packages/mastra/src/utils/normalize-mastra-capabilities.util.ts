import { isPromise } from "node:util/types";

import type { DynamicArgument } from "@mastra/core/types";

/**
 * Converts an array of Mastra primitives (`Tool`, `Agent`, or `Workflow`) into an `id`-keyed record,
 * rejecting duplicate IDs.
 * @param items - Array of Mastra primitives
 * @param kind - Primitive kind for error reporting
 * @throws {Error} When two instances share an ID.
 * @returns Record mapping each `item.id` to its instance
 */
function toIdRecord<TItem extends { id: string }>(
  items: readonly TItem[] | Record<string, TItem>,
  kind: "tool" | "agent" | "workflow",
): Record<string, TItem> {
  // Already compiled v8 agents can still pass keyed capabilities.
  if (!Array.isArray(items)) {
    return items as Record<string, TItem>;
  }

  const record = Object.create(null) as Record<string, TItem>;

  for (const item of items as readonly TItem[]) {
    if (Object.hasOwn(record, item.id)) {
      throw new Error(`Duplicate Mastra ${kind} id "${item.id}".`);
    }
    record[item.id] = item;
  }

  return record;
}

/**
 * Indexes static instances immediately and deferred instances when Mastra asks
 * for them. Synchronous callbacks stay synchronous for agent discovery.
 * @template TItem - Mastra primitive with a stable ID.
 * @param input - Instance array or a callback returning one.
 * @param kind - Primitive kind for duplicate ID diagnostics.
 * @returns An ID record or a callback resolving an ID record.
 * @throws {Error} When two instances share an ID.
 */
export function normalizeMastraCapabilities<TItem extends { id: string }>(
  input: DynamicArgument<readonly TItem[]>,
  kind: "tool" | "agent" | "workflow",
): DynamicArgument<Record<string, TItem>> {
  if (typeof input !== "function") {
    return toIdRecord(input, kind);
  }
  return (context) => {
    const items = input(context);
    return isPromise(items)
      ? items.then((resolved) => toIdRecord(resolved, kind))
      : toIdRecord(items, kind);
  };
}
