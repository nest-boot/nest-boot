import { isPermanentFileKey } from "./is-permanent-file-key.util.js";

it.each([
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/01/05/6636648d-0c03-405c-9ca4-bdef0dd88af9.report.txt",
  "files/1999/09/30/abcdef01-2345-7678-a9ab-cdef01234567.tar.gz",
  "files/2026/12/21/00000000-0000-4000-b000-000000000000.webp",
])(
  "accepts valid lowercase UUIDv4 and UUIDv7 permanent storage path %s",
  (path) => {
    expect(isPermanentFileKey(path)).toBe(true);
  },
);

it.each([
  "other/files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png/extra",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png\\extra",
  "tmp/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/26/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/20265/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/1/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/123/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/2/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/210/019b7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019B7CD3-9DAD-71D1-80B4-00C04FD430C8.png",
  "files/2026/12/21/019b7cd3-9dad-11d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-51d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-70b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-c0b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd30-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9da-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad0-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d10-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b40-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c80.png",
  "files/2026/12/21/019g7cd3-9dad-71d1-80b4-00c04fd430c8.png",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8",
  "files/2026/12/21/019b7cd3-9dad-71d1-80b4-00c04fd430c8.",
  "files/2026/12/21/id-OTAwNzE5OTI1NDc0MDk5Mw.png",
  "files/2026/12/21/../A.png",
  "files/2026/12/20/123.txt",
])("rejects invalid permanent storage path %s", (path) => {
  expect(isPermanentFileKey(path)).toBe(false);
});
