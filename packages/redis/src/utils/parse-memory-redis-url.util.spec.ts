import { parseMemoryRedisUrl } from "./parse-memory-redis-url.util.js";

describe("parseMemoryRedisUrl", () => {
  it.each([
    ["memory://", {}],
    ["memory:///", {}],
    ["memory:///0", { db: 0 }],
    ["memory:///15", { db: 15 }],
    ["memory://shared-store", { name: "shared-store" }],
    ["memory://shared%20store/2", { name: "shared store", db: 2 }],
  ] as const)("parses %s", (rawUrl, expected) => {
    expect(parseMemoryRedisUrl(new URL(rawUrl))).toEqual(expected);
  });

  it.each([
    ["memory://user:pass@shared", "credentials"],
    ["memory://shared:6379", "port"],
    ["memory://shared?db=1", "query parameters or fragments"],
    ["memory://shared#frag", "query parameters or fragments"],
    ["memory:///abc", "Invalid database index"],
    ["memory:///-1", "Invalid database index"],
    ["memory:///0/extra", "Invalid database index"],
  ] as const)("rejects %s (%s)", (rawUrl, expectedMessage) => {
    expect(() => parseMemoryRedisUrl(new URL(rawUrl))).toThrow(expectedMessage);
  });
});
