import { randomUUID } from "node:crypto";

import { EntityManager } from "@mikro-orm/core";
import { RequestContext } from "@nest-boot/request-context";

import { AuthContextService } from "../../src/core/services/auth-context.service.js";
import { Session, SessionService, User } from "../../src/index.js";
import { createAuthRlsFixture } from "../fixtures/auth-rls.fixture.js";

it("batches active sessions across users with independent page limits", async () => {
  const fixture = await createAuthRlsFixture();
  try {
    const { orm, module, moduleRef } = fixture;
    const admin = orm.em.fork();
    const users = ["actor", "target"].map((name) =>
      admin.create(User, {
        name,
        email: `${name}@example.test`,
        emailVerified: true,
        permissions: name === "actor" ? ["admin.session:read"] : [],
      }),
    );
    const addSession = (user: User, expiresAt = new Date(Date.now() + 60000)) =>
      admin.create(Session, { user, token: randomUUID(), expiresAt });
    addSession(users[0]);
    addSession(users[0]);
    const active = addSession(users[1]);
    addSession(users[1], new Date(0));
    await admin.flush();

    const queries: string[] = [];
    orm.config.set("onQuery", (sql) => {
      if (sql.includes('from "session"')) {
        queries.push(sql);
      }
      return sql;
    });
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, orm.em.fork());
        module.get(AuthContextService).initialize({ user: users[0] });
        const service = module.get(SessionService);
        const pages = await Promise.all(
          users.map((user) =>
            service.getSessionConnectionByUser(user, { first: 1 }),
          ),
        );
        expect(pages.map((page) => page.pageInfo.hasNextPage)).toEqual([
          true,
          false,
        ]);
        expect(pages[1].edges[0].node.id).toBe(active.id);
        for (const [index, page] of pages.entries()) {
          expect(page.edges).toHaveLength(1);
          expect(page.edges[0].node.user.id).toBe(users[index].id);
          expect(Reflect.get(page.edges[0].node, "token")).toBeUndefined();
        }
        expect(queries).toHaveLength(1);
        expect(queries[0]).not.toContain('"token"');
      },
      { type: "test", moduleRef },
    );
  } finally {
    await fixture.close();
  }
});
