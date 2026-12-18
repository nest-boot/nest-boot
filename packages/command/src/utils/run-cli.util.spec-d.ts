import { expectTypeOf } from "vitest";

import { runCli } from "../index.js";

it("takes no arguments when running the project CLI", () => {
  expectTypeOf(runCli).parameters.toEqualTypeOf<[]>();
});
