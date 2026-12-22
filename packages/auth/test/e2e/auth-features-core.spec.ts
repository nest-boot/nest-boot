import { verifyAuthFeatures } from "../fixtures/auth-feature-bootstrap.fixture.js";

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

it("keeps disabled features out of the schema and database even with configured roles and grants", async () => {
  await verifyAuthFeatures(
    {
      features: {
        admin: { enabled: false },
        workspace: { enabled: false, roles: { guest: [] } },
        apiKey: {
          user: { enabled: false, allowedPermissions: ["admin.user:read"] },
        },
        oauthProvider: {
          enabled: false,
          allowedPermissions: ["workspace:read"],
        },
      },
    },
    { admin: false, workspace: false, owners: [] },
  );
}, 30000);
