import {
  getCurrentAccessCredential,
  SystemApiKeyEntity,
  Workspace,
  WorkspaceMember,
} from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";
import { Controller, ForbiddenException, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";

import { MastraMcpServerFactory } from "../mastra-mcp-server.factory.js";

/** Serves a standalone MCP request after workspace authentication. */
@Controller()
export abstract class MastraMcpController {
  constructor(
    private readonly mastraMcpServerFactory: MastraMcpServerFactory,
  ) {}

  /**
   * Dispatches an authenticated MCP request with the caller's current tool permissions.
   * @param req - Incoming transport request.
   * @param res - Response owned by Mastra.
   */
  @Post()
  async handle(@Req() req: Request, @Res() res: Response): Promise<void> {
    const credential = getCurrentAccessCredential();
    if (!credential) {
      throw new ForbiddenException();
    }
    const workspace = RequestContext.get(Workspace);
    // System keys have no member. Scope their tasks to the authenticated workspace.
    const subject =
      credential instanceof SystemApiKeyEntity
        ? workspace
        : RequestContext.get(WorkspaceMember);
    if (!workspace || !subject) {
      throw new ForbiddenException();
    }

    const oauth = "clientId" in credential;
    const auth = {
      clientId: oauth ? credential.clientId : `api-key:${credential.id}`,
      extra: { sub: subject.id },
      scopes: credential.permissions,
      token: oauth
        ? (/^(?:Bearer|DPoP)\s+(\S+)$/i.exec(
            req.headers.authorization ?? "",
          )?.[1] ?? "")
        : "",
    };
    // Keep the access token available to the SDK but out of JSON and object spreads.
    Object.defineProperty(auth, "token", { enumerable: false });
    const authenticatedRequest = Object.assign(req, { auth });
    const url = new URL(req.originalUrl, "http://localhost");
    const server = await this.mastraMcpServerFactory.create();
    try {
      await server.startHTTP({
        req: authenticatedRequest,
        res,
        url,
        httpPath: url.pathname,
      });
    } finally {
      await server.close();
    }
  }
}
