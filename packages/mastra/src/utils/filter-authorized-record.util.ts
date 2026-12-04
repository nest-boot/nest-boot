import { evaluateMastraPrimitiveDiscovery } from "./evaluate-mastra-primitive-discovery.util.js";
import { isPromiseLike } from "./is-promise-like.util.js";
import { populateAuthorizedRecord } from "./populate-authorized-record.util.js";

/**
 * Filters a record of Mastra primitives (`tools`, `agents`, or `workflows`) to only
 * entries permitted by `@PreAuthorize(...)` in the current `RequestContext`, returning a
 * null-prototype dictionary synchronously when all checks are synchronous (preserving
 * `Agent.listAgents()` synchronous callers) or a `Promise` when any check is async.
 * @template TRecord - Record type returned by `listTools`, `listAgents`, or `listWorkflows`
 * @param record - Raw primitive map resolved by the agent
 * @param options - Discovery options passed to the listing method
 * @param onAuthorizedEntry - Optional hook invoked for each authorized value
 * @returns Filtered null-prototype record (or Promise thereof) containing only authorized entries
 */
export function filterAuthorizedRecord<TRecord>(
  record: TRecord,
  options: unknown,
  onAuthorizedEntry?: (value: unknown) => void,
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
        evaluateMastraPrimitiveDiscovery(value, options),
      ]);
    }
  } catch (error) {
    for (const [, , allowed] of decisions) {
      if (isPromiseLike(allowed)) {
        void Promise.resolve(allowed).catch(() => undefined);
      }
    }
    throw error;
  }

  if (decisions.some(([, , allowed]) => isPromiseLike(allowed))) {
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
