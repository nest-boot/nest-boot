import { describe, expect, it } from "vitest";

import { parseCustomFieldValue } from "./custom-field-values";
import type { CustomFieldType } from "@/gql/graphql";

describe("custom field create inputs", () => {
  it.each<[CustomFieldType, string, unknown]>([
    ["TEXT", "", undefined],
    ["TEXT", "007", "007"],
    ["URL", "mailto:test@example.org", "mailto:test@example.org"],
    ["TEXTAREA", "one\ntwo", "one\ntwo"],
    ["BOOLEAN", "false", false],
    ["INTEGER", "0", 0],
    ["DECIMAL", "0.25", 0.25],
    ["DATE", "2026-11-30", "2026-11-30"],
    ["DATETIME", "2026-11-30T10:15:00Z", "2026-11-30T10:15:00.000Z"],
    ["URL", "https://example.org", "https://example.org"],
    ["MONEY", "12.50 usd", { amount: "12.50", currency: "USD" }],
    ["JSON", '{"count":0}', { count: 0 }],
    ["TEXT_LIST", "red\nblue", ["red", "blue"]],
    ["INTEGER_LIST", "0\n3", [0, 3]],
    ["DECIMAL_LIST", "0.2\n1", [0.2, 1]],
    ["URL_LIST", "https://example.org", ["https://example.org"]],
    ["DATE_LIST", "2026-11-30", ["2026-11-30"]],
    ["DATETIME_LIST", "2026-11-30T10:15:00Z", ["2026-11-30T10:15:00Z"]],
  ])("serializes %s input %s", (type, input, expected) => {
    expect(parseCustomFieldValue(type, input)?.value).toEqual(expected);
  });
  it.each<[CustomFieldType, string]>([
    ["JSON", "null"],
    ["TEXT_LIST", Array(129).fill("x").join("\n")],
    ["DECIMAL", "0.0000000001"],
    ["URL", "ftp://example.org"],
    ["INTEGER_LIST", "1.5"],
    ["INTEGER_LIST", "0x10"],
    ["DECIMAL_LIST", "1,2"],
    ["DATE_LIST", "2026-02-31"],
    ["MONEY", "1.25"],
    ["DATETIME", "tomorrow"],
  ])("rejects invalid %s input", (type, input) => {
    expect(() => parseCustomFieldValue(type, input)).toThrow();
  });
});
