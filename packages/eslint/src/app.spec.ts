import app from "./app.js";
import structure from "./app-structure-config.js";
import base from "./base.js";
import nestBoot from "./index.js";

describe("@nest-boot/eslint/app", () => {
  it("combines migration ignores, base, plugin recommended and app structure configurations in order", () => {
    expect(app).toEqual([
      { ignores: ["src/database/migrations/**"] },
      ...base,
      ...nestBoot.configs.recommended,
      ...structure,
    ]);
  });
});
