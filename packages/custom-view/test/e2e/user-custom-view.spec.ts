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
    const execute = (
      source: string,
      variableValues?: Record<string, unknown>,
    ) =>
      graphql({
        schema: executable,
        contextValue: { req: {} },
        source,
        variableValues,
      });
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
    const retired = em.create(UserCustomView, {
      user,
      name: "Retired view",
      resourceType: "RETIRED",
      definition: {},
    });
    em.create(Note, {
      user,
      title: "Notes",
      createdAt: new Date("2026-12-02T18:00:00Z"),
    });
    await em.flush();
    const service = app.get(UserCustomViewService);
    await expect(service.get(crypto.randomUUID())).rejects.toThrow(
      /user identity/,
    );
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
        RequestContext.set(Session, new Session());
        const created = await execute(
          `mutation($input: CreateUserCustomViewInput!) {
            createUserCustomView(input: $input) { id name }
          }`,
          { input: { name: " Saved ", resourceType: "NOTE", definition } },
        );
        expect(created).toEqual({
          data: {
            createUserCustomView: { id: expect.any(String), name: "Saved" },
          },
        });
        const view = created.data?.createUserCustomView as { id: string };
        await expect(service.get(retired.id, "NOTE")).resolves.toBeNull();
        const notes = () =>
          execute(
            "query Notes($id: ID!) { notes(first: 1, customViewId: $id) { edges { node { title } } } }",
            { id: view.id },
          );
        expect(await notes()).toEqual({
          data: { notes: { edges: [{ node: { title: "Notes" } }] } },
        });
        expect(
          await execute(
            "{ userCustomViews(resourceType: NOTE, first: 1) { edges { node { id definition { filter orderBy { field direction } } } } } }",
          ),
        ).toEqual({
          data: {
            userCustomViews: { edges: [{ node: { id: view.id, definition } }] },
          },
        });
        await expect(
          service.create({ name: "   ", resourceType: "NOTE", definition }),
        ).rejects.toThrow(/View name/);
        await expect(service.list("ISSUE", { first: 1 })).rejects.toThrow(
          /Unknown custom view resource/,
        );
        const [valid, missing] = await Promise.all([
          service.get(view.id),
          service.get(crypto.randomUUID()),
        ]);
        expect(valid?.id).toBe(view.id);
        expect(missing).toBeNull();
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
        expect(
          await execute(
            "mutation($input: UpdateUserCustomViewInput!) { updateUserCustomView(input: $input) { name } }",
            { input: { id: view.id, name: "New name" } },
          ),
        ).toEqual({ data: { updateUserCustomView: { name: "New name" } } });
        expect((await service.get(view.id))?.definition).toEqual(definition);
        RequestContext.set(User, other);
        expect(
          await execute("query($id: ID!) { userCustomView(id: $id) { id } }", {
            id: view.id,
          }),
        ).toEqual({ data: { userCustomView: null } });
        expect((await notes()).errors?.[0]?.extensions).toEqual({
          code: "BAD_USER_INPUT",
          http: { status: 400 },
        });
        await expect(service.delete(view.id)).rejects.toMatchObject({
          status: 404,
        });
        RequestContext.set(User, user);
        expect(
          await execute(
            "mutation($id: ID!) { deleteUserCustomView(id: $id) }",
            { id: view.id },
          ),
        ).toEqual({ data: { deleteUserCustomView: view.id } });
      },
      { type: "test" },
    );
  } finally {
    await app.close();
  }
});
