import { createResourceServerChallenge } from "@better-auth/oauth-provider";
import { Inject, Injectable } from "@nestjs/common";
import type { Auth } from "better-auth";
import { APIError } from "better-auth/api";
import { fromNodeHeaders } from "better-auth/node";
import {
  createDpopReplayStore,
  DPOP_SIGNING_ALGORITHMS,
  enforceDpopBinding,
  isDpopBindingError,
  parseAccessTokenAuthorization,
} from "better-auth/oauth2";
import type { Request, Response } from "express";

import { hashApiKey } from "../../api-key/utils/hash-api-key.util.js";
import { AUTH_TOKEN } from "../../core/constants/auth.constants.js";
import type { AuthContextPatch } from "../../core/interfaces/auth-context-patch.interface.js";
import { OAUTH_TOKEN_PREFIX } from "../constants/oauth-provider.constants.js";
import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";
import { OAuthGrantService } from "./oauth-grant.service.js";

/** Adapts Better Auth's Fetch challenge to a Nest request without consuming the request body. */
@Injectable()
export class OAuthAuthenticationService {
  constructor(
    @Inject(AUTH_TOKEN) private readonly auth: Auth,
    private readonly oAuthGrantService: OAuthGrantService,
  ) {}

  /**
   * Verifies an OAuth credential and returns its membership or sends the OAuth challenge.
   * @param req - Protected resource request.
   * @param res - Outgoing response.
   * @param resource - Resource selected by the request path.
   * @param challengeScopes - Delegated permissions to request.
   * @param isChallengeEndpoint - Whether to return the configured resource’s JSON-RPC challenge.
   * @returns The validated identity when processing can continue.
   */
  async authenticate(
    req: Request,
    res: Response,
    resource: OAuthResourceOptions,
    challengeScopes: string[],
    isChallengeEndpoint: boolean,
  ): Promise<AuthContextPatch | null> {
    // DPoP binds the proof to the actual request path, independently of the token audience.
    const target = new URL(resource.identifier);
    target.pathname = req.originalUrl.split("?")[0];
    const request = new globalThis.Request(target, {
      method: req.method,
      headers: fromNodeHeaders(req.headers),
    });
    let identity;
    try {
      const authorization = parseAccessTokenAuthorization(
        req.headers.authorization,
      );
      if (!authorization?.token || authorization.scheme === "Unknown") {
        throw new APIError("UNAUTHORIZED", {
          message: "Missing OAuth access token",
        });
      }
      const prefix = OAUTH_TOKEN_PREFIX.opaqueAccessToken;
      const verified = authorization.token.startsWith(prefix)
        ? await this.oAuthGrantService.resolve({
            token: hashApiKey(authorization.token.slice(prefix.length)),
            resource: resource.identifier,
          })
        : null;
      if (!verified) {
        throw new APIError("UNAUTHORIZED", {
          error: "invalid_token",
          message: "Invalid OAuth access token",
        });
      }
      await enforceDpopBinding({
        authorization,
        payload: { cnf: verified.confirmation ?? undefined },
        proofJwt: request.headers.get("dpop") ?? undefined,
        method: request.method,
        url: request.url,
        replayStore: createDpopReplayStore(await this.auth.$context),
      });
      identity = verified.identity;
    } catch (cause) {
      const error = isDpopBindingError(cause)
        ? new APIError("UNAUTHORIZED", {
            error: cause.code,
            message: cause.message,
          })
        : cause;
      const challenge = createResourceServerChallenge(
        error,
        resource.identifier,
        {
          request,
          challengeScopes,
          dpopSigningAlgorithms: DPOP_SIGNING_ALGORITHMS,
        },
      );
      if (!challenge) {
        throw error;
      }
      new Headers(challenge.headers).forEach((value, key) =>
        res.setHeader(key, value),
      );
      if (!isChallengeEndpoint) {
        res.status(challenge.statusCode).end();
        return null;
      }
      res.status(challenge.statusCode).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: challenge.message },
        id: null,
      });
      return null;
    }
    if (!identity) {
      res.status(403).end();
    }
    return identity;
  }
}
