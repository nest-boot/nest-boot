import { isPromise } from "node:util/types";

import { evaluateMastraPrimitiveDiscovery } from "./evaluate-mastra-primitive-discovery.util.js";
import { populateAuthorizedRecord } from "./populate-authorized-record.util.js";

/**
 * Filters a record of Mastra primitives (`tools`, `agents`, or `workflows`) to only
 * entries permitted by `@MastraAuthorize(...)` in the current `RequestContext`, returning a
 * null-prototype dictionary synchronously when all checks are synchronous (preserving
 * `Agent.listAgents()` synchronous callers) or a `Promise` when any check is async.
 * @template TRecord - Record type returned by `listTools`, `listAgents`, or `listWorkflows`
 * @param record - Raw primitive map resolved by the agent
 * @param options - Discovery options passed to the listing method
 * @param policy - Discovery rules for the calling surface
 * @param policy.onAuthorizedEntry - Optional hook invoked for each authorized value
 * @param policy.requireAuthorization - Hide primitives with no explicit authorization rules
 * @returns Filtered null-prototype record (or Promise thereof) containing only authorized entries
 */
export function filterAuthorizedRecord<TRecord>(
  record: TRecord,
  options: unknown,
  {
    onAuthorizedEntry,
    requireAuthorization,
  }: {
    onAuthorizedEntry?: (value: unknown) => void;
    requireAuthorization?: boolean;
  },
): TRecord | Promise<TRecord> {
  if (typeof record !== "object" || record === null) {
    return record;
  }

  const filtered = Object.create(null) as Record<string, unknown>;
  const entries = Object.entries(record as Record<string, unknown>);
  if (entries.length === 0) {
    return filtered as TRecord;
  }

  const decisions: (readonly [string, unknown, boolean | Promise<boolean>])[] =
    [];
  try {
    for (const [key, value] of entries) {
      decisions.push([
        key,
        value,
        evaluateMastraPrimitiveDiscovery(value, options, requireAuthorization),
      ]);
    }
  } catch (error) {
    for (const [, , allowed] of decisions) {
      if (isPromise(allowed)) {
        void allowed.catch(() => undefined);
      }
    }
    throw error;
  }

  if (decisions.some(([, , allowed]) => isPromise(allowed))) {
    return Promise.all(
      decisions.map(
        async ([key, value, allowed]) => [key, value, await allowed] as const,
      ),
    ).then(
      (resolved) =>
        populateAuthorizedRecord(
          filtered,
          resolved,
          onAuthorizedEntry,
        ) as TRecord,
    );
  }

  return populateAuthorizedRecord(
    filtered,
    decisions as readonly (readonly [string, unknown, boolean])[],
    onAuthorizedEntry,
  ) as TRecord;
}
