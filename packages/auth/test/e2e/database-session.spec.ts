import { EntityManager, MikroORM } from "@mikro-orm/core";
import { PgliteDriver } from "@mikro-orm/pglite";
import { DatabaseModule, DatabaseSession } from "@nest-boot/database";
import { HashService } from "@nest-boot/hash";
import { Mailer } from "@nest-boot/mailer";
import { REQUEST, RequestContext } from "@nest-boot/request-context";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";

import { AuthModule } from "../../src/auth.module.js";
import { User } from "../../src/core/entities/user.entity.js";
import { AuthContextService } from "../../src/core/services/auth-context.service.js";

it("starts the HTTP fork as anonymous and preserves application variables across identity changes", async () => {
  const app = await Test.createTestingModule({
    imports: [
      DatabaseModule.forRoot({
        driver: PgliteDriver,
        dbName: "memory://",
        session: () =>
          RequestContext.current().type === "http"
            ? { variables: { "app.trace.id": RequestContext.id } }
            : undefined,
      }),
      AuthModule.forRoot({
        secret:
          "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_",
        baseURL: "http://localhost:3000",
      }),
    ],
  })
    .overrideProvider(HashService)
    .useValue({ hash: vi.fn(), verify: vi.fn() })
    .overrideProvider(Mailer)
    .useValue({ close: vi.fn(), sendMail: vi.fn() })
    .compile();
  try {
    const moduleRef = app.get(ModuleRef);
    const orm = app.get<MikroORM<PgliteDriver>>(MikroORM);
    const auth = app.get(AuthContextService);
    await orm.em.execute("create role anonymous nologin noinherit");
    await orm.em.execute("create role authenticated nologin noinherit");
    const http = new RequestContext({ type: "http", moduleRef });
    http.set(REQUEST, {
      headers: { "x-workspace": "42", cookie: "workspace=99" },
    });
    await RequestContext.run(async () => {
      const read = () =>
        orm.em.execute(
          "select current_user as role, current_setting('app.auth.user.id', true) as uid, current_setting('app.trace.id', true) as trace",
        );
      const initial = http.getOrThrow(EntityManager);
      expect(initial.getSessionContext()).toEqual({
        role: "anonymous",
        variables: {
          "app.trace.id": http.id,
          "app.auth.user.id": "",
          "app.auth.workspace.id": "",
          "app.auth.workspace_member.id": "",
          "app.selected.workspace.id": "",
        },
      });
      const anon = [{ role: "anonymous", uid: "", trace: http.id }];
      expect(await read()).toEqual(anon);
      const user = Object.assign(new User(), {
        id: crypto.randomUUID(),
        roles: [],
      });
      auth.initialize({ user });
      expect(http.getOrThrow(EntityManager)).not.toBe(initial);
      expect(DatabaseSession.get()?.role).toBe("authenticated");
      expect(await read()).toEqual([
        { role: "authenticated", uid: user.id, trace: http.id },
      ]);
      auth.clear();
      expect(await read()).toEqual(anon);
    }, http);
    await RequestContext.run(
      (ctx) => {
        expect(
          ctx.getOrThrow(EntityManager).getSessionContext(),
        ).toBeUndefined();
      },
      { type: "job", moduleRef },
    );
  } finally {
    await app.close();
  }
});
