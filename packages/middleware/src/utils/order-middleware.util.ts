/// <reference lib="es2025.collection" />
/// <reference lib="es2025.iterator" />

import type { MiddlewareOrder } from "../interfaces/middleware-order.interface.js";

/**
 * Orders a snapshot of registrations, breaking ties by registration order.
 * @template Key - Unique registration key.
 * @template Target - Name or class referenced by an ordering hint.
 * @template Options - Registration data with optional ordering hints.
 * @param registrations - Handlers and their ordering hints.
 * @param targetOf - Resolves the target shared by matching registrations.
 * @returns Entries in execution order.
 * @throws {Error} If the ordering hints form a cycle.
 * @internal
 */
export function orderMiddleware<
  Key,
  Target,
  Options extends MiddlewareOrder<Target>,
>(
  registrations: ReadonlyMap<Key, Options>,
  targetOf: (key: Key) => Target,
): [Key, Options][] {
  const pending = new Set(
    Array.from(registrations, ([key, options]) => ({
      key,
      options,
      predecessors: new Set<Key>(),
    })),
  );
  const targets = Map.groupBy(pending, ({ key }) => targetOf(key));
  for (const { key, options, predecessors } of pending) {
    for (const target of options.before ?? []) {
      for (const next of targets.get(target) ?? []) {
        next.predecessors.add(key);
      }
    }
    for (const target of options.after ?? []) {
      for (const previous of targets.get(target) ?? []) {
        predecessors.add(previous.key);
      }
    }
  }

  const ordered = new Map<Key, Options>();
  while (pending.size) {
    const ready = pending
      .values()
      .find(({ predecessors }) => predecessors.isSubsetOf(ordered));
    if (!ready) {
      const blocked = Array.from(pending, ({ key }) => {
        const target = targetOf(key);
        return typeof target === "function" ? target.name : String(target);
      });
      throw new Error(
        `Circular dependency detected in middleware ordering. Blocked middleware: ${blocked.join(", ")}`,
      );
    }
    pending.delete(ready);
    ordered.set(ready.key, ready.options);
  }
  return [...ordered];
}
