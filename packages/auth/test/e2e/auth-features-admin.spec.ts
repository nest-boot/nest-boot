import { verifyAuthFeatures } from "../fixtures/auth-feature-bootstrap.fixture.js";

it("enables administration without implicitly enabling system credentials", async () => {
  await verifyAuthFeatures(
    { features: { admin: { enabled: true } } },
    {
      admin: true,
      workspace: false,
      owners: [],
    },
  );
}, 30000);

it("keeps user credentials independent when administration is enabled without system keys", async () => {
  await verifyAuthFeatures(
    {
      features: {
        admin: { enabled: true },
        apiKey: { user: { enabled: true } },
      },
    },
    { admin: true, workspace: false, owners: ["User"] },
  );
}, 30000);
