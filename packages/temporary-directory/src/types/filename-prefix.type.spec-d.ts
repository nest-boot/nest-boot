import { expectTypeOf } from "vitest";

import type { FilenamePrefix } from "./filename-prefix.type.js";

it("validates filename prefix literals without narrowing dynamic strings", () => {
  type Invalid = "" | "." | ".." | "a/b" | "a\\b" | "C:tmp" | "a\0b";
  expectTypeOf<FilenamePrefix<Invalid>>().toBeNever();
  expectTypeOf<
    FilenamePrefix<"nest-boot-" | Invalid>
  >().toEqualTypeOf<"nest-boot-">();
  expectTypeOf<FilenamePrefix<string>>().toEqualTypeOf<string>();
});
