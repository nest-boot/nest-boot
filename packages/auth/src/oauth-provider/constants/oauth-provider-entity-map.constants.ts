import { OAuthAccessToken } from "../entities/oauth-access-token.entity.js";
import { OAuthClient } from "../entities/oauth-client.entity.js";
import { OAuthClientAssertion } from "../entities/oauth-client-assertion.entity.js";
import { OAuthClientResource } from "../entities/oauth-client-resource.entity.js";
import { OAuthConsent } from "../entities/oauth-consent.entity.js";
import { OAuthRefreshToken } from "../entities/oauth-refresh-token.entity.js";
import { OAuthResource } from "../entities/oauth-resource.entity.js";

/** Better Auth adapter mappings for the optional OAuth provider. */
export const oauthProviderEntityMap = {
  oauthClient: OAuthClient,
  oauthResource: OAuthResource,
  oauthClientResource: OAuthClientResource,
  oauthRefreshToken: OAuthRefreshToken,
  oauthAccessToken: OAuthAccessToken,
  oauthConsent: OAuthConsent,
  oauthClientAssertion: OAuthClientAssertion,
};
