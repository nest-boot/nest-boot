import { BadRequestException } from "@nestjs/common";
import * as fc from "fast-check";

import { createTestAuthContext } from "../../../test/fixtures/auth-context.fixture.js";
import { persistedEntity } from "../../../test/fixtures/persisted-entity.fixture.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { User } from "../entities/user.entity.js";
import { AuthContextService } from "./auth-context.service.js";

it("looks up each UUID, bigint or slug in a single query", async () => {
  const selector = fc.oneof(
    fc.uuid().map((id) => ({ id })),
    fc.bigInt(-(2n ** 63n), 2n ** 63n - 1n).map((id) => ({ id: String(id) })),
    fc.stringMatching(/^[a-z][a-z0-9]{2,29}$/).map((slug) => ({ slug })),
  );
  await fc.assert(
    fc.property(selector, async (where) => {
      const findOne = vi.fn().mockResolvedValue(null);
      const service = createTestAuthContext({ findOne });
      const value = "id" in where ? where.id : where.slug;
      await expect(service.findSelectedWorkspace(value)).resolves.toBeNull();
      expect(findOne).toHaveBeenCalledExactlyOnceWith(
        Workspace,
        where,
        undefined,
      );
    }),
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
