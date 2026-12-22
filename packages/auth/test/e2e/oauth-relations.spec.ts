import { oauthProvider } from "@better-auth/oauth-provider";

import { mikroOrmAdapter } from "../../src/core/adapters/utils/mikro-orm-adapter.util.js";
import { authEntityMap } from "../../src/core/constants/auth-entity-map.constants.js";
import { oauthProviderEntityMap } from "../../src/oauth-provider/constants/oauth-provider-entity-map.constants.js";
import { createAuthRlsFixture } from "../fixtures/auth-rls.fixture.js";

it("round-trips OAuth IDs and preserves grants when only the login session is deleted", async () => {
  const { orm, close } = await createAuthRlsFixture({
    extraEntities: Object.values(oauthProviderEntityMap),
  });
  try {
    const em = orm.em.fork();
    const entities = { ...authEntityMap, ...oauthProviderEntityMap };
    const clientId = "https://client.example.org/client.json";
    const resourceId = "https://api.example/resource";
    const adapter = mikroOrmAdapter({ orm, entities })({
      plugins: [
        oauthProvider({
          loginPage: "/login",
          consentPage: "/consent",
          resources: [resourceId],
        }),
      ],
    });
    const user = em.create(entities.user, {
      name: "OAuth owner",
      email: "owner@example.com",
      emailVerified: true,
    });
    const expiresAt = new Date(Date.now() + 60_000);
    const session = em.create(entities.session, {
      token: "session",
      user,
      expiresAt,
    });
    await em.persist([user, session]).flush();

    const userId = user.id;
    const sessionId = session.id;
    await adapter.create({
      model: "oauthClient",
      data: {
        clientId,
        userId,
        redirectUris: ["https://client.example.org/callback"],
      },
    });
    await adapter.create({
      model: "oauthResource",
      data: { identifier: resourceId, name: "Example" },
    });
    await adapter.create({
      model: "oauthClientResource",
      data: { clientId, resourceId },
    });
    const grant = { clientId, userId, scopes: ["read"] };
    await adapter.create({ model: "oauthConsent", data: grant });
    const refresh = await adapter.create<{ id: string }>({
      model: "oauthRefreshToken",
      data: { ...grant, token: "refresh", sessionId, expiresAt },
    });
    await adapter.create({
      model: "oauthAccessToken",
      data: {
        ...grant,
        token: "access",
        sessionId,
        expiresAt,
        refreshId: refresh.id,
      },
    });
    const find = (model: string) =>
      adapter.findOne({
        model,
        where: [{ field: "clientId", value: clientId }],
      });
    expect(await find("oauthClientResource")).toMatchObject({
      clientId,
      resourceId,
    });
    expect(await find("oauthAccessToken")).toMatchObject({
      ...grant,
      sessionId,
      refreshId: refresh.id,
    });
    await em.nativeDelete(entities.session, sessionId);
    for (const model of ["oauthAccessToken", "oauthRefreshToken"]) {
      expect(await find(model)).toMatchObject({ ...grant, sessionId: null });
    }
    await em.nativeDelete(entities.user, userId);
    for (const model of [
      "oauthClient",
      "oauthClientResource",
      "oauthConsent",
      "oauthAccessToken",
      "oauthRefreshToken",
    ]) {
      expect(await find(model)).toBeNull();
    }
    expect(
      await em.count(entities.oauthResource, { identifier: resourceId }),
    ).toBe(1);
  } finally {
    await close();
  }
});
