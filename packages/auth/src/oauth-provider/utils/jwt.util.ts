import type { JwtService } from "@nest-boot/jwt";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import type { JwtOptions } from "better-auth/plugins";

/**
 * Provides OAuth access token signing and public keys without issuing session JWTs.
 * @param service - Application key store and signer.
 * @returns The JWT contract consumed by Better Auth's OAuth provider.
 */
export function jwt(service: JwtService) {
  const options = {
    jwt: {
      sign(payload, header) {
        if (header?.typ !== "at+jwt") {
          throw new Error("Expected an OAuth access token");
        }
        return service.sign(payload, {
          type: header.typ,
          preserveClaims: true,
        });
      },
    },
  } satisfies JwtOptions;
  return {
    id: "jwt",
    options,
    endpoints: {
      // The provider reads this endpoint in process. Only JwtModule publishes the keys.
      getJwks: createAuthEndpoint.serverOnly(
        { method: "GET" },
        async () => await service.getJwks(),
      ),
    },
  } satisfies BetterAuthPlugin;
}
