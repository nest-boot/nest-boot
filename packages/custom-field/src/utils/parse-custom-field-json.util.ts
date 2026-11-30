import { none } from "stream-chain/defs.js";
import Assembler from "stream-json/core/assembler.js";
import { jsonParser, type TokenSource } from "stream-json/core/parser.js";
import { z } from "zod";

import type { JsonValue } from "../types/json-value.type.js";
import { getDecimalParts } from "./get-decimal-parts.util.js";
import { isPostgresString } from "./is-postgres-string.util.js";

const maxDepth = 32;
const chunkSize = 16 * 1024;

/**
 * Decodes a submitted field synchronously for both the form and the server.
 * @param input - Byte-limited JSON text.
 * @param ctx - Receives input errors with the offending field path when available.
 * @param listItems - When present, enforces the scalar-list contract during assembly.
 * @returns The decoded value, or the Zod failure sentinel.
 */
export function parseCustomFieldJson(
  input: string,
  ctx: z.RefinementCtx,
  listItems?: "scalar" | "number",
) {
  // The flushable tokenizer accepts the stream-chain EOF sentinel at runtime.
  const tokenize = jsonParser({ maxDepth, streamValues: false }) as (
    chunk: string | typeof none,
  ) => ReturnType<TokenSource>;
  const assembler = new Assembler<JsonValue>({
    numberAsString: listItems === "number",
  });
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
          if (
            listItems &&
            (token.name === "startObject" ||
              (token.name === "startArray" && !assembler.done))
          ) {
            message = "Expected a list of scalar values";
          } else if (
            listItems &&
            token.name !== "endArray" &&
            Array.isArray(assembler.current) &&
            assembler.current.length >= 128
          ) {
            message = "Lists allow at most 128 items";
          } else if (listItems === "number" && token.name === "stringValue") {
            // Keep numeric tokens exact without accepting a quoted number.
            message = "Expected a JSON number";
          } else if (token.name === "keyValue") {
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
          } else if (token.name === "numberValue" && !listItems) {
            const number = Number(token.value);
            if (!Number.isFinite(number)) {
              message = "Invalid JSON number";
            } else if (token.value !== String(number)) {
              const original = getDecimalParts(token.value);
              const stored = getDecimalParts(String(number));
              if (
                original?.coefficient !== stored?.coefficient ||
                original?.exponent !== stored?.exponent
              ) {
                message =
                  "JSON number loses precision; use a string to preserve its digits";
              }
            }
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
