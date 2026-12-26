/**
 * Extracts field-level comparison operands from a `search-syntax` query string
 * matching its lexical rules (single/double quoted strings without backslash escapes,
 * `:`, `:>`, `:>=`, `:<`, `:<=` comparators, and comma-separated value lists).
 * @param query - Raw search query string.
 * @param targetFields - Field names whose operands should be collected.
 * @returns Matched field operands with their raw text and whether they were quoted.
 */
export function extractQueryFieldValues(
  query: string,
  targetFields: ReadonlySet<string>,
): { field: string; value: string; quoted: boolean }[] {
  const results: { field: string; value: string; quoted: boolean }[] = [];
  const len = query.length;
  let index = 0;

  const skipWhitespace = (): void => {
    while (index < len && /\s/.test(query[index])) {
      index += 1;
    }
  };

  const skipQuoted = (quote: string): void => {
    const close = query.indexOf(quote, index + 1);
    index = close === -1 ? len : close + 1;
  };

  const readComparatorLength = (): number => {
    if (query[index] !== ':') {
      return 0;
    }
    const two = query.slice(index, index + 3);
    if (two === ':>=' || two === ':<=') {
      return 3;
    }
    const one = query.slice(index, index + 2);
    if (one === ':>' || one === ':<') {
      return 2;
    }
    return 1;
  };

  while (index < len) {
    skipWhitespace();
    if (index >= len) {
      break;
    }

    const ch = query[index];
    if (ch === '"' || ch === "'") {
      skipQuoted(ch);
      continue;
    }
    if (ch === '-' || ch === '(' || ch === ')' || ch === ',') {
      index += 1;
      continue;
    }

    const tokenStart = index;
    while (index < len && !/[\s:(),"']/.test(query[index])) {
      index += 1;
    }
    const token = query.slice(tokenStart, index);

    skipWhitespace();
    const comparatorLen = readComparatorLength();
    if (comparatorLen === 0) {
      continue;
    }
    index += comparatorLen;

    const collect = targetFields.has(token);
    while (index < len) {
      skipWhitespace();
      if (index >= len || query[index] === ')') {
        break;
      }

      const valueStart = query[index];
      if (valueStart === '"' || valueStart === "'") {
        const close = query.indexOf(valueStart, index + 1);
        const value =
          close === -1 ? query.slice(index + 1) : query.slice(index + 1, close);
        index = close === -1 ? len : close + 1;
        if (collect) {
          results.push({ field: token, value, quoted: true });
        }
      } else {
        const literalStart = index;
        while (index < len && !/[\s(),"']/.test(query[index])) {
          index += 1;
        }
        const value = query.slice(literalStart, index);
        if (collect && value.length > 0) {
          results.push({ field: token, value, quoted: false });
        }
      }

      skipWhitespace();
      if (index < len && query[index] === ',') {
        index += 1;
        continue;
      }
      break;
    }
  }

  return results;
}
