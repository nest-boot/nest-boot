import type { JsonValue } from "../types/json-value.type.js";
import { isPostgresString } from "./is-postgres-string.util.js";

type Segment = string | number;
interface Entry {
  value: JsonValue;
  key?: Segment;
  parent?: Entry;
}

/**
 * Omits reserved record keys and validates the freshly decoded JSON in place.
 * @param value - JSON decoded from the submitted string.
 * @returns The path to an unsupported key, string or number, if present.
 */
export function prepareJsonValue(value: JsonValue): Segment[] | undefined {
  const pending: Entry[] = [{ value }];
  for (let entry = pending.pop(); entry; entry = pending.pop()) {
    const item = entry.value;
    if (
      (typeof entry.key === "string" && !isPostgresString(entry.key)) ||
      (typeof item === "string" && !isPostgresString(item)) ||
      (typeof item === "number" && !Number.isFinite(item))
    ) {
      const path: Segment[] = [];
      for (
        let node: Entry | undefined = entry;
        node?.key !== undefined;
        node = node.parent
      ) {
        path.push(node.key);
      }
      return path.reverse();
    }
    if (Array.isArray(item)) {
      for (const [key, child] of item.entries()) {
        pending.push({ value: child, key, parent: entry });
      }
    } else if (item !== null && typeof item === "object") {
      // Preserve the previous JSON record decoder's omission of this reserved key.
      Reflect.deleteProperty(item, "__proto__");
      for (const [key, child] of Object.entries(item)) {
        pending.push({ value: child, key, parent: entry });
      }
    }
  }
}
