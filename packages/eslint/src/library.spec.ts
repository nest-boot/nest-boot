import base from "./base.js";
import nestBoot from "./index.js";
import library from "./library.js";

describe("@nest-boot/eslint/library", () => {
  it("combines base and plugin recommended presets in order", () => {
    expect(library).toEqual([...base, ...nestBoot.configs.recommended]);
  });
});
