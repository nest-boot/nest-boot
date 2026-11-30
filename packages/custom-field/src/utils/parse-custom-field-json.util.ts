import { none } from "stream-chain/defs.js";
import Assembler from "stream-json/core/assembler.js";
import { jsonParser, type TokenSource } from "stream-json/core/parser.js";
import { z } from "zod";

import type { JsonValue } from "../types/json-value.type.js";
import { isPostgresString } from "./is-postgres-string.util.js";

const maxDepth = 32;
const chunkSize = 16 * 1024;

/**
 * Decodes a submitted field synchronously for both the form and the server.
 * @param input - Byte-limited JSON text.
 * @param ctx - Receives input errors with the offending field path when available.
 * @returns The decoded value, or the Zod failure sentinel.
 */
export function parseCustomFieldJson(input: string, ctx: z.RefinementCtx) {
  // The flushable tokenizer accepts the stream-chain EOF sentinel at runtime.
  const tokenize = jsonParser({ maxDepth, streamValues: false }) as (
    chunk: string | typeof none,
  ) => ReturnType<TokenSource>;
  const assembler = new Assembler<JsonValue>();
  // Match the previous decoder's handling of one leading byte-order mark.
  let offset = input.charCodeAt(0) === 0xfeff ? 1 : 0;

  try {
    for (;;) {
      const done = offset >= input.length;
      const batch = tokenize(
        done ? none : input.slice(offset, offset + chunkSize),
      );
      if (batch !== none) {
        for (const token of batch.values) {
          let message: string | undefined;
          if (token.name === "keyValue") {
            if (!isPostgresString(token.value)) {
              message =
                "JSON keys must contain valid Unicode and cannot include U+0000";
            } else if (
              token.value === "__proto__" ||
              (token.value === "prototype" &&
                assembler.path.at(-1) === "constructor")
            ) {
              message = "This JSON key is reserved";
            }
          } else if (
            token.name === "stringValue" &&
            !isPostgresString(token.value)
          ) {
            message =
              "JSON strings must contain valid Unicode and cannot include U+0000";
          } else if (
            token.name === "numberValue" &&
            !Number.isFinite(Number(token.value))
          ) {
            message = "Invalid JSON number";
          }
          if (message) {
            const path = assembler.path;
            const key =
              token.name === "keyValue"
                ? token.value
                : Array.isArray(assembler.current)
                  ? assembler.current.length
                  : assembler.key;
            if (key !== null) {
              path.push(key);
            }
            ctx.addIssue({ code: "custom", message, path });
            return z.NEVER;
          }
          assembler.consume(token);
        }
      }
      if (done) {
        return assembler.current;
      }
      offset += chunkSize;
    }
  } catch (error) {
    ctx.addIssue({
      code: "custom",
      message:
        error instanceof RangeError
          ? `JSON nesting exceeds ${String(maxDepth)} levels`
          : "Invalid JSON",
    });
    return z.NEVER;
  }
}
