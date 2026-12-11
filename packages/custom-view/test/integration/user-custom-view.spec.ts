import { EntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import { AuthAbility, Session, User } from "@nest-boot/auth";
import { GraphQLSchemaHost } from "@nest-boot/graphql";
import { OrderDirection } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { graphql, printSchema } from "graphql";

import {
  UserCustomView,
  UserCustomViewService,
  WorkspaceCustomView,
} from "../../src/index.js";
import { compile, Note } from "./custom-view.fixture.js";

it("creates user views without workspace support and emits only registered operations", async () => {
  const app = (await compile(false)).createNestApplication();
  app.useLogger(false);
  try {
    const orm = app.get(MikroORM);
    expect(orm.getMetadata().has(UserCustomView)).toBe(true);
    expect(orm.getMetadata().has(WorkspaceCustomView)).toBe(false);
    await app.init();
    const executable = app.get(GraphQLSchemaHost).schema;
    const schema = printSchema(executable);
    expect(schema).toContain("createUserCustomView(");
    expect(schema).toContain("resourceType: CustomViewResourceType!");
    expect(schema).not.toContain("createWorkspaceCustomView");
    expect(schema).not.toContain("type WorkspaceCustomView ");
    expect(schema).toContain("resourceType: UserCustomViewResourceType!");
    await orm.em.execute("create role authenticated");
    await orm.em.execute("create role anonymous");
    await orm.schema.create();
    const em = orm.em.fork();
    const user = em.create(User, {
      name: "Reader",
      email: "reader@example.test",
      emailVerified: true,
    });
    const other = em.create(User, {
      name: "Other",
      email: "other@example.test",
      emailVerified: true,
    });
    em.create(Note, {
      user,
      title: "Notes",
      createdAt: new Date("2026-12-02T18:00:00Z"),
    });
    await em.flush();
    const service = app.get(UserCustomViewService);
    await RequestContext.run(
      async () => {
        RequestContext.set(EntityManager, em);
        RequestContext.set(
          AuthAbility,
          new AuthAbility([{ action: "read", subject: Note }]),
        );
        RequestContext.set(User, user);
        const definition = {
          filter: {
            title: { $eq: "Notes" },
            created_at: { $gte: "2026-12-01" },
          },
          orderBy: { field: "CREATED_AT", direction: OrderDirection.ASC },
        };
        const view = await service.create({
          name: " Saved ",
          resourceType: "NOTE",
          definition,
        });
        const notes = () =>
          graphql({
            schema: executable,
            contextValue: { req: {} },
            source:
              "query Notes($id: ID!) { notes(first: 1, customViewId: $id) { edges { node { title } } } }",
            variableValues: { id: view.id },
          });
        RequestContext.set(Session, new Session());
        expect(await notes()).toEqual({
          data: { notes: { edges: [{ node: { title: "Notes" } }] } },
        });
        expect(view.name).toBe("Saved");
        expect(
          (await service.list("NOTE", { first: 1 })).edges[0]?.node.definition,
        ).toEqual(definition);
        await expect(
          service.update({
            id: view.id,
            definition: {
              orderBy: { field: "name", direction: OrderDirection.ASC },
            },
          }),
        ).rejects.toMatchObject({ status: 400 });
        await expect(
          service.update({
            id: view.id,
            definition: { filter: { unknown: true } },
          }),
        ).rejects.toMatchObject({ status: 400 });
        await service.update({ id: view.id, name: "New name" });
        expect((await service.get(view.id))?.definition).toEqual(definition);
        RequestContext.set(User, other);
        expect(await service.get(view.id)).toBeNull();
        expect((await notes()).errors?.[0]?.message).toMatch(/not found/i);
        await expect(service.delete(view.id)).rejects.toMatchObject({
          status: 404,
        });
        RequestContext.set(User, user);
        expect(await service.delete(view.id)).toBe(view.id);
      },
      { type: "test" },
    );
  } finally {
    await app.close();
  }
});
