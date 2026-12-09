const CHAR_TAB = 9;
const CHAR_LF = 10;
const CHAR_CR = 13;
const CHAR_SPACE = 32;
const CHAR_QUOTE = 34;
const CHAR_OPEN_BRACKET = 91;
const CHAR_BACKSLASH = 92;
const CHAR_CLOSE_BRACKET = 93;
const CHAR_OPEN_BRACE = 123;
const CHAR_CLOSE_BRACE = 125;

/**
 * Advances past JSON whitespace characters starting at `start`.
 * @param text - Input JSON string.
 * @param start - Starting character index.
 * @returns Index of the first non-whitespace character, or `text.length`.
 */
function skipWhitespace(text: string, start: number): number {
  let index = start;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (
      code !== CHAR_SPACE &&
      code !== CHAR_TAB &&
      code !== CHAR_LF &&
      code !== CHAR_CR
    ) {
      break;
    }
    index += 1;
  }
  return index;
}

/**
 * Advances past a JSON double-quoted string starting at the opening quote.
 * @param text - Input JSON string.
 * @param start - Index of the opening `"`.
 * @returns Index immediately after the closing `"`, or `-1` if unterminated.
 */
function skipString(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length) {
    const code = text.charCodeAt(index);
    if (code === CHAR_BACKSLASH) {
      index += 2;
      continue;
    }
    if (code === CHAR_QUOTE) {
      return index + 1;
    }
    index += 1;
  }
  return -1;
}

/**
 * Iteratively skips a balanced JSON object or array starting at its opening token.
 * @param text - Input JSON string.
 * @param start - Index of the opening `{` or `[`.
 * @returns Index immediately after the matching closing token, or `-1` if malformed.
 */
function skipContainer(text: string, start: number): number {
  let index = start + 1;
  let depth = 1;

  while (index < text.length && depth > 0) {
    const code = text.charCodeAt(index);
    if (code === CHAR_QUOTE) {
      const next = skipString(text, index);
      if (next < 0) {
        return -1;
      }
      index = next;
      continue;
    }
    if (code === CHAR_OPEN_BRACE || code === CHAR_OPEN_BRACKET) {
      depth += 1;
    } else if (code === CHAR_CLOSE_BRACE || code === CHAR_CLOSE_BRACKET) {
      depth -= 1;
    }
    index += 1;
  }

  return depth === 0 ? index : -1;
}

/**
 * Creates a Pino `hooks.streamWrite` callback that limits JSON nesting depth.
 *
 * Uses a single-pass iterative scanner so deeply nested payloads cannot
 * exhaust the call stack and retained numeric tokens (including BigInts) stay
 * byte-for-byte intact.
 * @param depth - Maximum nesting depth following Node.js `util.inspect` semantics.
 * @returns Stream write hook transforming serialized JSON lines when depth is exceeded.
 */
export function createDepthStreamWrite(
  depth: number,
): (line: string) => string {
  const maxDepth = Math.max(0, Math.trunc(depth));

  return (line: string): string => {
    const first = skipWhitespace(line, 0);
    if (first >= line.length) {
      return line;
    }
    const firstCode = line.charCodeAt(first);
    if (firstCode !== CHAR_OPEN_BRACE && firstCode !== CHAR_OPEN_BRACKET) {
      return line;
    }

    let index = first;
    let currentDepth = 0;
    let copyStart = 0;
    let chunks: string[] | undefined;

    while (index < line.length) {
      const code = line.charCodeAt(index);

      if (code === CHAR_QUOTE) {
        const next = skipString(line, index);
        if (next < 0) {
          return line;
        }
        index = next;
        continue;
      }

      if (code === CHAR_OPEN_BRACE || code === CHAR_OPEN_BRACKET) {
        const closingCode =
          code === CHAR_OPEN_BRACE ? CHAR_CLOSE_BRACE : CHAR_CLOSE_BRACKET;
        const nextNonSpace = skipWhitespace(line, index + 1);
        if (
          nextNonSpace < line.length &&
          line.charCodeAt(nextNonSpace) === closingCode
        ) {
          index = nextNonSpace + 1;
          continue;
        }

        if (currentDepth > maxDepth) {
          const end = skipContainer(line, index);
          if (end < 0) {
            return line;
          }
          chunks ??= [];
          chunks.push(
            line.slice(copyStart, index),
            code === CHAR_OPEN_BRACE ? '"[Object]"' : '"[Array]"',
          );
          copyStart = end;
          index = end;
          continue;
        }

        currentDepth += 1;
        index += 1;
        continue;
      }

      if (code === CHAR_CLOSE_BRACE || code === CHAR_CLOSE_BRACKET) {
        currentDepth -= 1;
        if (currentDepth < 0) {
          return line;
        }
        index += 1;
        continue;
      }

      index += 1;
    }

    if (currentDepth !== 0 || chunks === undefined) {
      return line;
    }

    chunks.push(line.slice(copyStart));
    return chunks.join("");
  };
}
