import { verifyAuthFeatures } from "../fixtures/auth-feature-bootstrap.fixture.js";

describe("core authentication without optional features", () => {
  it("keeps registration and sessions without implicitly enabling credentials", async () => {
    await verifyAuthFeatures(
      {},
      {
        admin: false,
        workspace: false,
        owners: [],
      },
    );
  }, 30000);
});
