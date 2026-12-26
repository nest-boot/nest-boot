import { GraphQLError } from 'graphql';

const MAX_ISSUE_SEARCH_LENGTH = 240;
const MAX_POSTGRES_INT4 = 2_147_483_647;
const MAX_NUMBER_TOKEN_REWRITES = 5;

/**
 * Validates length and expands standalone issue number tokens (`#42`, `42`)
 * outside quoted strings and field comparison clauses into `(number:42 OR 42)`.
 * @param query - Raw connection search string.
 * @returns Normalized query string, `null` when whitespace-only, or `undefined` when omitted.
 */
export function normalizeIssueSearchQuery(
  query?: string | null,
): string | null | undefined {
  if (query == null) {
    return query;
  }
  const trimmed = query.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > MAX_ISSUE_SEARCH_LENGTH) {
    throw new GraphQLError(
      `Search query must be at most ${MAX_ISSUE_SEARCH_LENGTH} characters`,
      { extensions: { code: 'BAD_USER_INPUT' } },
    );
  }

  let output = '';
  const len = trimmed.length;
  let index = 0;
  let rewriteCount = 0;
  let expectingFieldValue = false;

  const consumeQuoted = (quote: string): string => {
    const close = trimmed.indexOf(quote, index + 1);
    const sliceEnd = close === -1 ? len : close + 1;
    const text = trimmed.slice(index, sliceEnd);
    index = sliceEnd;
    return text;
  };

  const readComparator = (): string => {
    if (trimmed[index] !== ':') {
      return '';
    }
    const three = trimmed.slice(index, index + 3);
    if (three === ':>=' || three === ':<=') {
      return three;
    }
    const two = trimmed.slice(index, index + 2);
    if (two === ':>' || two === ':<') {
      return two;
    }
    return ':';
  };

  while (index < len) {
    const ch = trimmed[index];

    if (/\s/.test(ch)) {
      output += ch;
      index += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      output += ch;
      index += 1;
      expectingFieldValue = false;
      continue;
    }

    if (ch === ',') {
      output += ch;
      index += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      output += consumeQuoted(ch);
      if (expectingFieldValue) {
        let peek = index;
        while (peek < len && /\s/.test(trimmed[peek])) {
          peek += 1;
        }
        expectingFieldValue = trimmed[peek] === ',';
      }
      continue;
    }

    const tokenStart = index;
    while (index < len && !/[\s:(),"']/.test(trimmed[index])) {
      index += 1;
    }
    const token = trimmed.slice(tokenStart, index);

    let lookahead = index;
    while (lookahead < len && /\s/.test(trimmed[lookahead])) {
      lookahead += 1;
    }
    if (lookahead < len && trimmed[lookahead] === ':' && !expectingFieldValue) {
      output += trimmed.slice(tokenStart, lookahead);
      index = lookahead;
      const comparator = readComparator();
      output += comparator;
      index += comparator.length;
      expectingFieldValue = true;
      continue;
    }

    if (expectingFieldValue) {
      output += token;
      let peek = index;
      while (peek < len && /\s/.test(trimmed[peek])) {
        peek += 1;
      }
      expectingFieldValue = trimmed[peek] === ',';
      continue;
    }

    const match = /^#?([1-9]\d{0,9})$/.exec(token);
    const digits = match?.[1];
    if (
      digits &&
      rewriteCount < MAX_NUMBER_TOKEN_REWRITES &&
      Number(digits) <= MAX_POSTGRES_INT4
    ) {
      rewriteCount += 1;
      output += `(number:${digits} OR ${digits})`;
    } else {
      output += token;
    }
  }

  return output;
}
