import { tokenizer } from "./tokenizer.util.js";

/**
 * Prepares text for a full-text column or a MikroORM `$fulltext` query.
 * @param input - Text to tokenize.
 * @returns Lowercase tokens joined by spaces, or null when no words remain.
 */
export function toSearchableText(input: string): string | null {
  return tokenizer(input).join(" ") || null;
}
