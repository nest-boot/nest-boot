import * as fc from "fast-check";

import { fileKeySegment } from "./file-key-segment.util.js";
import { isPermanentFileKey } from "./is-permanent-file-key.util.js";

it("keeps UUID paths stable and encodes other IDs into distinct safe segments", () => {
  const uuid = "019b7cd3-9dad-71d1-80b4-00c04fd430c8";
  expect(fileKeySegment(uuid)).toBe(uuid);
  expect(fileKeySegment("prefix-" + uuid)).toMatch(/^id-/);
  expect(fileKeySegment(uuid + "-suffix")).toMatch(/^id-/);
  const ids = [
    "",
    uuid,
    "prefix-" + uuid,
    uuid + "-suffix",
    "9007199254740993",
    "../A:1?x#y",
    "../a:1?x#y",
  ];
  const segments = ids.map(fileKeySegment);
  expect(new Set(segments).size).toBe(ids.length);
  for (const segment of segments) {
    expect(segment).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(isPermanentFileKey(`files/2026/12/21/${segment}.png`)).toBe(true);
  }
  expect(isPermanentFileKey("files/2026/12/21/../A.png")).toBe(false);
});

it("round-trips arbitrary text IDs through one permanent storage segment", async () => {
  await fc.assert(
    fc.property(fc.string({ unit: "binary", maxLength: 64 }), (id) => {
      const segment = fileKeySegment(id);
      expect(segment).toMatch(/^id-[A-Za-z0-9_-]*$/);
      expect(Buffer.from(segment.slice(3), "base64url").toString()).toBe(id);
      expect(isPermanentFileKey(`files/2026/12/20/${segment}.txt`)).toBe(true);
    }),
  );
});

it.each([
  "other/files/2026/12/20/id-a.txt",
  "tmp/2026/12/20/id-a.txt",
  "files/2026/12/20/id-a",
  "files/2026/12/20/id-a.",
  "files/2026/12/20/id-a.txt/b",
  "files/2026/12/20/id-a.txt\\b",
  "files/2026/12/20/Aid-a.txt",
  "files/2026/12/20/id-..txt/..",
  "files/2026/12/20/123.txt",
])("rejects invalid storage paths %s", (path) => {
  expect(isPermanentFileKey(path)).toBe(false);
});
