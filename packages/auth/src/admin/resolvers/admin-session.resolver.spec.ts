import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { Mocked } from "vitest";

import { type Session } from "../../core/entities/session.entity.js";
import { type User } from "../../core/entities/user.entity.js";
import { type SessionService } from "../../core/services/session.service.js";
import { type AdminUserService } from "../services/admin-user.service.js";
import { AdminSessionResolver } from "./admin-session.resolver.js";

describe("AdminSessionResolver", () => {
  it("rejects missing users before revoking their sessions", async () => {
    const { resolver, sessionService } = createResolver({
      revokeSession: vi.fn().mockRejectedValue(new NotFoundException()),
      revokeUserSessions: vi.fn().mockRejectedValue(new NotFoundException()),
    });
    await expect(
      resolver.sessionRevoke("missing", "session-1"),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(resolver.userSessionsRevoke("missing")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(sessionService.revokeSession).toHaveBeenCalledWith(
      "missing",
      "session-1",
    );
    expect(sessionService.revokeUserSessions).toHaveBeenCalledWith("missing");
  });

  it("delegates administrator-wide session revocation and propagates permission failures", async () => {
    const user = { id: "user-1" } as User;
    const { resolver, sessionService } = createResolver({
      revokeUserSessions: vi.fn(async () => 0),
    });
    await expect(resolver.userSessionsRevoke(user.id)).resolves.toBe(true);
    expect(sessionService.revokeUserSessions).toHaveBeenCalledWith(user.id);
    sessionService.revokeUserSessions.mockRejectedValueOnce(
      new ForbiddenException(),
    );
    await expect(resolver.userSessionsRevoke(user.id)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("does not change cookies when there is no impersonation to restore", async () => {
    const { resolver, sessionService } = createResolver(
      { setSessionCookie: vi.fn() },
      { stopImpersonatingSession: vi.fn(async () => null) },
    );
    await expect(resolver.userImpersonationStop()).resolves.toBeNull();
    expect(sessionService.setSessionCookie).not.toHaveBeenCalled();
  });

  it("manages user sessions without exposing missing users", async () => {
    const user = { id: "user-1" } as User;
    const session = {
      id: "session-1",
      token: "token-1",
      expiresAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Session;
    const { resolver, sessionService } = createResolver({
      revokeSession: vi.fn(async () => true),
    });

    await expect(resolver.sessionRevoke(user.id, session.id)).resolves.toBe(
      true,
    );
    expect(sessionService.revokeSession).toHaveBeenCalledWith(
      user.id,
      session.id,
    );
  });

  it("starts and stops impersonation through AdminUserService", async () => {
    const administrator = { id: "admin-1" } as User;
    const target = { id: "user-1" } as User;
    const { resolver, adminUserService, sessionService } = createResolver(
      {
        setSessionCookie: vi.fn(async () => undefined),
      },
      {
        impersonateUserSession: vi.fn(async () => target),
        stopImpersonatingSession: vi.fn(async () => administrator),
      },
    );

    await expect(resolver.userImpersonationStart(target.id)).resolves.toBe(
      target,
    );
    expect(adminUserService.impersonateUserSession).toHaveBeenCalledWith(
      target.id,
    );
    expect(sessionService.setSessionCookie).not.toHaveBeenCalled();

    await expect(resolver.userImpersonationStop()).resolves.toBe(administrator);
    expect(adminUserService.stopImpersonatingSession).toHaveBeenCalledWith();
  });
});

/**
 * Returns test resolver and its mocked dependencies.
 * @param sessionOverrides - Session service methods replaced for this test.
 * @param adminOverrides - AdminUserService methods replaced for this test.
 * @returns Test resolver and its mocked dependencies.
 */
function createResolver(
  sessionOverrides: Partial<SessionService> = {},
  adminOverrides: Partial<AdminUserService> = {},
) {
  const sessionService = {
    ...sessionOverrides,
  } as unknown as Mocked<SessionService>;
  const adminUserService = {
    ...adminOverrides,
  } as unknown as Mocked<AdminUserService>;
  return {
    resolver: new AdminSessionResolver(sessionService, adminUserService),
    sessionService,
    adminUserService,
  };
}
