import { BadRequestException } from "@nestjs/common";
import * as fc from "fast-check";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { User } from "../entities/user.entity.js";
import { AuthContextService } from "./auth-context.service.js";

it("tries an exact text ID before its possible slug alias", async () => {
  await fc.assert(
    fc.property(fc.string({ unit: "binary", maxLength: 64 }), async (id) => {
      const workspace = { id };
      const findOne = vi.fn().mockResolvedValue(workspace);
      const service = createTestAuthContext(
        { findOne },
        { primaryKey: { type: "text", generate: () => id } },
      );
      expect(await service.findSelectedWorkspace(id)).toBe(workspace);
      expect(findOne).toHaveBeenCalledExactlyOnceWith(
        Workspace,
        { id },
        undefined,
      );
    }),
  );
});

it("falls back to a slug only when the selected text ID is absent", async () => {
  const workspace = { id: "Team_1" };
  const findOne = vi
    .fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValue(workspace);
  const service = createTestAuthContext(
    { findOne },
    { primaryKey: { type: "text", generate: () => workspace.id } },
  );
  expect(await service.findSelectedWorkspace("acme")).toBe(workspace);
  expect(findOne).toHaveBeenNthCalledWith(
    1,
    Workspace,
    { id: "acme" },
    undefined,
  );
  expect(findOne).toHaveBeenNthCalledWith(
    2,
    Workspace,
    { slug: "acme" },
    undefined,
  );
});

it("prefers a matching text ID even when the selector is a valid slug", async () => {
  const findOne = vi.fn().mockResolvedValue({ id: "acme" });
  const service = createTestAuthContext(
    { findOne },
    { primaryKey: { type: "text", generate: () => "acme" } },
  );
  expect(await service.findSelectedWorkspace("acme")).toEqual({ id: "acme" });
  expect(findOne).toHaveBeenCalledExactlyOnceWith(
    Workspace,
    { id: "acme" },
    undefined,
  );
});

it("returns null when the workspace feature is disabled", async () => {
  const service = new AuthContextService(
    null,
    {} as never,
    {} as never,
    null,
    {} as never,
  );
  await expect(service.findSelectedWorkspace("acme")).resolves.toBeNull();
});

it("maps only database input failures to invalid selectors", async () => {
  const denied = new Error("permission denied");
  const findOne = vi
    .fn()
    .mockRejectedValueOnce(Object.assign(new Error(), { code: "22P02" }))
    .mockRejectedValueOnce(denied);
  const service = createTestAuthContext({ findOne });
  await expect(service.findSelectedWorkspace("unknown/id")).rejects.toThrow(
    new BadRequestException("Invalid workspace slug"),
  );
  await expect(service.findSelectedWorkspace("unknown/id")).rejects.toBe(
    denied,
  );
});

it.each([
  {},
  { features: {} },
  { features: { workspace: { enabled: false } } },
])(
  "skips membership lookup without an enabled workspace feature (%j)",
  async (options) => {
    const em = {
      getContext: vi.fn().mockReturnThis(),
      getSessionContext: vi.fn(),
      findOne: vi.fn(),
    };
    const service = createTestAuthContext(em, options);
    await expect(
      service.findWorkspaceMember(
        persistedEntity(new User()),
        persistedEntity(new Workspace()),
      ),
    ).resolves.toBeNull();
    expect(em.findOne).not.toHaveBeenCalled();
  },
);

it("returns no membership when the workspace repository is unavailable", async () => {
  const service = new AuthContextService(
    null,
    {} as never,
    {} as never,
    null,
    {} as never,
    { features: { workspace: { enabled: true } } },
  );
  await expect(
    service.findWorkspaceMember(
      persistedEntity(new User()),
      persistedEntity(new Workspace()),
    ),
  ).resolves.toBeNull();
});
