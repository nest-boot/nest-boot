import { verifyAuthFeatures } from "../fixtures/auth-feature-bootstrap.fixture.js";

it("enables only user credentials with a single registered subtype", async () => {
  await verifyAuthFeatures(
    { features: { apiKey: { user: { enabled: true } } } },
    { admin: false, workspace: false, owners: ["User"] },
  );
}, 30000);
