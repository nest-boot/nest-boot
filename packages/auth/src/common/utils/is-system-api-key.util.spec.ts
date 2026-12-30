import { isSystemApiKey } from "./is-system-api-key.util.js";

it("keeps OAuth grants member-scoped even if extra metadata resembles a system key", () => {
  const grant = {
    accessTokenId: "token-id",
    clientId: "client",
    memberId: "member",
    permissions: ["workspace:read"],
    kind: "system_account",
  };
  expect(isSystemApiKey(grant)).toBe(false);
});
