import app from "./app.js";
import structure from "./app-structure-config.js";
import recommended from "./recommended.js";

describe("@nest-boot/eslint/app", () => {
  it("inherits recommended with migration ignores and app structure configurations in order", () => {
    expect(app).toEqual([
      { ignores: ["src/database/migrations/**"] },
      ...recommended,
      ...structure,
    ]);
  });
});
