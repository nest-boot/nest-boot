import { verifyAuthFeatures } from "../fixtures/auth-feature-bootstrap.fixture.js";

it("enables workspace credentials without user credentials or administration", async () => {
  await verifyAuthFeatures(
    {
      features: {
        workspace: { enabled: true },
        apiKey: { workspace: { enabled: true } },
      },
    },
    { admin: false, workspace: true, owners: ["WorkspaceMember"] },
  );
}, 30000);

it("uses application-generated bigint keys across login, workspaces and credentials", async () => {
  let sequence = 9007199254740992n;
  await verifyAuthFeatures(
    {
      primaryKey: { type: "bigint", generate: () => String(++sequence) },
      features: {
        workspace: { enabled: true },
        apiKey: { workspace: { enabled: true }, user: { enabled: true } },
      },
    },
    { admin: false, workspace: true, owners: ["User", "WorkspaceMember"] },
  );
}, 30000);
