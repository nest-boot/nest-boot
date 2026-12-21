import {
  EntityManager,
  type MikroORM,
  type SessionContext,
} from "@mikro-orm/core";
import {
  RequestContext,
  RequestContextMiddlewareManager,
} from "@nest-boot/request-context";
import type { ModuleRef } from "@nestjs/core";

import { DatabaseCoreModule } from "./database-core.module.js";
import { DatabaseSession } from "./index.js";

/**
 * Wires a recording manager fork to the real request middleware chain.
 * @param session - Optional session contribution from the root options.
 * @returns Middleware registry, fork spy and context module reference.
 */
function setup(session?: () => SessionContext | undefined) {
  const manager = new RequestContextMiddlewareManager();
  const fork = vi.fn((options: { session?: SessionContext }) => ({
    getSessionContext: () => options.session,
  }));
  new DatabaseCoreModule({ em: { fork } } as unknown as MikroORM, manager, {
    session,
  });
  const moduleRef = {
    get: (token: unknown) =>
      token === RequestContextMiddlewareManager ? manager : undefined,
  } as unknown as ModuleRef;
  return { manager, fork, moduleRef };
}

describe("DatabaseSession", () => {
  it("merges independent middleware and root options once per concurrent fork", async () => {
    const { manager, fork, moduleRef } = setup(() => ({
      variables: { "app.feature": true },
    }));
    manager.use(
      "role",
      (_ctx, next) => {
        DatabaseSession.setRole("reader");
        return next();
      },
      { before: ["database"] },
    );
    manager.use(
      "tenant",
      async (ctx, next) => {
        DatabaseSession.setVariables({ "app.tenant.id": ctx.id });
        await Promise.resolve();
        expect(DatabaseSession.get()?.variables).toEqual({
          "app.tenant.id": ctx.id,
        });
        return await next();
      },
      { before: ["database"] },
    );
    await Promise.all(
      ["first", "second"].map((id) =>
        RequestContext.run(
          (ctx) => {
            const expected = {
              role: "reader",
              variables: { "app.tenant.id": id, "app.feature": true },
            };
            expect(ctx.getOrThrow(EntityManager).getSessionContext()).toEqual(
              expected,
            );
            const snapshot = DatabaseSession.get();
            expect(snapshot).toEqual(expected);
            if (snapshot) {
              snapshot.role = "changed";
            }
            expect(DatabaseSession.get()).toEqual(expected);
            expect(() => {
              DatabaseSession.setRole("late");
            }).toThrow('before "database"');
          },
          { moduleRef, type: "http", id },
        ),
      ),
    );
    expect(fork).toHaveBeenCalledTimes(2);
  });

  it.each<SessionContext>([
    { role: "owner" },
    { variables: { "app.tenant.id": "other" } },
    { variables: { "APP.TENANT.ID": "other" } },
  ])(
    "rejects a conflicting root contribution %o before forking",
    async (session) => {
      const { manager, fork, moduleRef } = setup(() => session);
      manager.use(
        "tenant",
        (_ctx, next) => {
          DatabaseSession.add({
            role: "reader",
            variables: { "app.tenant.id": "one" },
          });
          return next();
        },
        { before: ["database"] },
      );
      const callback = vi.fn();
      await expect(
        RequestContext.run(callback, { type: "http", moduleRef }),
      ).rejects.toThrow("already configured");
      expect(fork).not.toHaveBeenCalled();
      expect(callback).not.toHaveBeenCalled();
    },
  );

  it("rejects duplicate variables atomically and prevents child writes", async () => {
    await RequestContext.run(
      async () => {
        expect(DatabaseSession.get()).toBeUndefined();
        DatabaseSession.setVariables({ "app.value": 1 });
        expect(() => {
          DatabaseSession.add({
            role: "reader",
            variables: { "app.value": 2 },
          });
        }).toThrow("app.value");
        await RequestContext.run(() => {
          expect(() => {
            DatabaseSession.setRole("child");
          }).toThrow("root middleware");
        });
        expect(DatabaseSession.get()).toEqual({
          variables: { "app.value": 1 },
        });
      },
      { type: "job" },
    );
  });
});
