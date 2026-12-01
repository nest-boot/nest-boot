import { createBaseApiKeySchema } from "./create-base-api-key-schema.util.js";

describe("createBaseApiKeySchema", () => {
  it("rejects a schema without any enabled credential owner", () => {
    expect(() =>
      createBaseApiKeySchema({ user: false, workspace: false, system: false }),
    ).toThrow("An API-key schema requires at least one enabled owner");
  });
});
