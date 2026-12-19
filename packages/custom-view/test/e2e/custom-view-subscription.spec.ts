import { EntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import {
  AuthAbility,
  Public,
  Workspace,
  WorkspaceMember,
} from "@nest-boot/auth";
import { Resolver, Subscription } from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";

import { WorkspaceCustomView } from "../../src/index.js";
import { compile, Issue } from "./custom-view.fixture.js";

it("reads the current saved filter and sharing state for every subscription event", async () => {
  let workspace: Workspace;
  let reader: WorkspaceMember;
  let view: WorkspaceCustomView;
  let writer: EntityManager;

  @Resolver()
  class Feed {
    @Public()
    @Subscription(() => Issue, { description: "Issue changes." })
    async *changed() {
      RequestContext.set(Workspace, workspace);
      RequestContext.set(WorkspaceMember, reader);
      RequestContext.set(
        AuthAbility,
        new AuthAbility([{ action: "read", subject: Issue }]),
      );
      RequestContext.set(EntityManager, writer.fork());
      yield { changed: {} };
      await writer.nativeUpdate(WorkspaceCustomView, view.id, {
        definition: { filter: { issue_priority: { $gt: 1 } } },
      });
      yield { changed: {} };
      await writer.nativeUpdate(WorkspaceCustomView, view.id, {
        shared: false,
      });
      yield { changed: {} };
    }
  }

  const module = await compile(true, undefined, [Feed]);
  const app = module.createNestApplication({ logger: false });
  try {
    await app.listen(0, "127.0.0.1");
    const orm = app.get(MikroORM);
    await orm.em.execute("create role authenticated");
    await orm.em.execute("create role anonymous");
    await orm.schema.create();
    writer = orm.em.fork();
    workspace = writer.create(Workspace, { name: "Workspace" });
    reader = writer.create(WorkspaceMember, { workspace, name: "Reader" });
    const owner = writer.create(WorkspaceMember, { workspace, name: "Owner" });
    view = writer.create(WorkspaceCustomView, {
      workspace,
      owner,
      shared: true,
      name: "Shared",
      resourceType: "ISSUE",
      definition: {},
    });
    writer.create(Issue, { workspace, priority: 1 });
    writer.create(Issue, { workspace, priority: 2 });
    await writer.flush();

    const response = await fetch((await app.getUrl()) + "/graphql", {
      method: "POST",
      headers: {
        accept: "text/event-stream",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        query:
          "subscription($id: ID!) { changed { childrenCount(customViewId: $id) { count } } }",
        variables: { id: view.id },
      }),
    });
    expect(response.status).toBe(200);
    const events = (await response.text())
      .split("\n")
      .filter((line) => line.startsWith("data: {"))
      .map((line) => JSON.parse(line.slice(6)) as unknown);
    expect(events).toMatchObject([
      { data: { changed: { childrenCount: { count: 2 } } } },
      { data: { changed: { childrenCount: { count: 1 } } } },
      { errors: [{ extensions: { code: "BAD_USER_INPUT" } }] },
    ]);
  } finally {
    await app.close();
  }
});
