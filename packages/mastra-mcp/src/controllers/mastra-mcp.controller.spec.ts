import * as auth from "@nest-boot/auth";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException } from "@nestjs/common";
import type { Request, Response } from "express";

import { MastraMcpServerFactory } from "../mastra-mcp-server.factory.js";
import { MastraMcpController } from "./mastra-mcp.controller.js";

class TestController extends MastraMcpController {}

describe("MastraMcpController", () => {
  const req = { originalUrl: "/api/mcp", headers: {} } as Request;
  const res = {} as Response;
  const grant: auth.OAuthGrant = {
    ownerType: "workspace_member",
    clientId: "client",
    memberId: "member-id",
    permissions: ["read"],
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([null, grant])(
    "rejects requests without an authenticated member for %j",
    async (credential) => {
      const factory = new MastraMcpServerFactory({
        name: "Test",
        version: "1.0.0",
        tools: [],
      });
      const create = vi.spyOn(factory, "create");
      const controller = new TestController(factory);
      vi.spyOn(auth, "getCurrentAccessCredential").mockReturnValue(credential);
      await expect(
        RequestContext.run(
          () => {
            RequestContext.set(auth.Workspace, {
              id: "workspace",
            } as auth.Workspace);
            return controller.handle(req, res);
          },
          { type: "http" },
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(create).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["success", "Bearer"],
    ["failure", "DPoP"],
  ])(
    "passes OAuth identity and closes the server after transport %s (%s)",
    async (outcome, scheme) => {
      const req = {
        originalUrl: "/api/mcp",
        headers: { authorization: scheme + " test.access.token" },
      } as Request;
      vi.spyOn(auth, "getCurrentAccessCredential").mockReturnValue(grant);
      const factory = new MastraMcpServerFactory({
        name: "Test",
        version: "1.0.0",
        tools: [],
      });
      const server = await factory.create();
      vi.spyOn(factory, "create").mockResolvedValueOnce(server);
      const start = vi.spyOn(server, "startHTTP");
      const close = vi.spyOn(server, "close");
      const controller = new TestController(factory);
      const dispatch = () =>
        RequestContext.run(
          async () => {
            RequestContext.set(auth.Workspace, {
              id: "workspace",
            } as auth.Workspace);
            RequestContext.set(auth.WorkspaceMember, {
              id: grant.memberId,
            } as auth.WorkspaceMember);
            await controller.handle(req, res);
          },
          { type: "http" },
        );
      if (outcome === "failure") {
        start.mockRejectedValueOnce(new Error("transport failed"));
        await expect(dispatch()).rejects.toThrow("transport failed");
      } else {
        start.mockResolvedValueOnce(undefined);
        await dispatch();
      }
      const { auth: info } = req as Request & { auth: { token: string } };
      expect(start).toHaveBeenCalledWith(expect.objectContaining({ req }));
      expect(info.token).toBe("test.access.token");
      expect(JSON.parse(JSON.stringify(info))).toEqual({
        clientId: "client",
        extra: { sub: grant.memberId },
        scopes: ["read"],
      });
      expect(close).toHaveBeenCalledTimes(1);
    },
  );
});
