import { createResourceServerChallenge } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { Inject, Injectable } from "@nestjs/common";
import type { Auth } from "better-auth";
import { fromNodeHeaders } from "better-auth/node";
import {
  createDpopReplayStore,
  DPOP_SIGNING_ALGORITHMS,
} from "better-auth/oauth2";
import type { Request, Response } from "express";

import { AUTH_TOKEN } from "../../core/constants/auth.constants.js";
import type { AuthContextPatch } from "../../core/interfaces/auth-context-patch.interface.js";
import type { OAuthResourceOptions } from "../interfaces/oauth-resource-options.interface.js";
import { OAuthGrantService } from "./oauth-grant.service.js";

/** Adapts Better Auth's Fetch challenge to a Nest request without consuming the request body. */
@Injectable()
export class OAuthAuthenticationService {
  private readonly resourceClient;

  constructor(
    @Inject(AUTH_TOKEN) private readonly auth: Auth,
    private readonly oAuthGrantService: OAuthGrantService,
  ) {
    this.resourceClient = oauthProviderResourceClient(auth).getActions();
  }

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
    let claims;
    try {
      claims = await this.resourceClient.verifyAccessTokenRequest(request, {
        verifyOptions: {
          audience: resource.identifier,
          typ: "at+jwt",
          requiredClaims: ["azp", "exp"],
        },
        dpop: { replayStore: createDpopReplayStore(await this.auth.$context) },
      });
    } catch (error) {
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
    const identity = await this.oAuthGrantService.resolve(claims, resource);
    if (!identity) {
      res.status(403).end();
    }
    return identity;
  }
}
