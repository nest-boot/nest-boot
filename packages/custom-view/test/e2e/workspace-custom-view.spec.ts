import { EntityManager } from "@mikro-orm/core";
import { MikroORM } from "@mikro-orm/pglite";
import {
  AuthAbility,
  Session,
  Workspace,
  WorkspaceMember,
} from "@nest-boot/auth";
import { GraphQLSchemaHost } from "@nest-boot/graphql";
import { OrderDirection } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { graphql } from "graphql";

import {
  WorkspaceCustomView,
  WorkspaceCustomViewService,
} from "../../src/index.js";
import {
  createCustomViewApp,
  inspectGuardArgs,
  Issue,
} from "./custom-view.fixture.js";
import { ViewGuard } from "./view-guard.fixture.js";

it.each(["uuid", "bigint"])("scopes views by %s Auth IDs", async (type) => {
  let id = 9007199254740992n;
  const viewReads: string[] = [];
  const app = await createCustomViewApp(
    true,
    (sql) => {
      if (/\bfrom\s+"workspace_custom_view"/i.test(sql)) {
        viewReads.push(sql);
      }
      return sql;
    },
    [],
    type === "bigint" ? { type, generate: () => String(++id) } : undefined,
  );
  try {
    const orm = app.get(MikroORM);
    const executable = app.get(GraphQLSchemaHost).schema;
    await orm.em.execute("create role authenticated");
    await orm.em.execute("create role anonymous");
    await orm.em.execute("grant authenticated to current_user");
    await orm.em.execute(
      "alter default privileges in schema public grant all on tables to authenticated",
    );
    await orm.schema.create();
    const execute = (source: string, variableValues: Record<string, unknown>) =>
      graphql({
        schema: executable,
        contextValue: { req: {} },
        source,
        variableValues,
      });
    const seed = orm.em.fork();
    const workspace = seed.create(Workspace, { name: "First" });
    const otherWorkspace = seed.create(Workspace, { name: "Second" });
    const alice = seed.create(WorkspaceMember, { workspace, name: "Alice" });
    const bob = seed.create(WorkspaceMember, { workspace, name: "Bob" });
    const outsider = seed.create(WorkspaceMember, {
      workspace: otherWorkspace,
      name: "Other",
    });
    const retired = seed.create(WorkspaceCustomView, {
      workspace,
      owner: alice,
      name: "Retired view",
      shared: true,
      resourceType: "RETIRED",
      definition: {},
    });
    const issues = [0, 1, 2, 3, 4, 5].map((priority) =>
      seed.create(Issue, { workspace, priority }),
    );
    await seed.flush();
    const service = app.get(WorkspaceCustomViewService);
    await expect(service.get(crypto.randomUUID())).rejects.toThrow(
      /workspace membership/,
    );
    const ability = new AuthAbility([{ action: "read", subject: Issue }]);
    await RequestContext.run(
      async () => {
        /**
         * @param member - Member acting in the current request.
         * @returns The corresponding restricted database session.
         */
        function select(member: WorkspaceMember) {
          const em = orm.em.fork({
            session: {
              role: "authenticated",
              variables: {
                "app.auth.workspace.id": member.workspace.id,
                "app.auth.workspace_member.id": member.id,
              },
            },
          });
          RequestContext.set(EntityManager, em);
          RequestContext.set(Workspace, member.workspace.unwrap());
          RequestContext.set(WorkspaceMember, member);
          RequestContext.set(AuthAbility, ability);
          return em;
        }
        select(alice);
        RequestContext.set(Session, new Session());
        const input = {
          resourceType: "ISSUE",
          name: "Priority",
          definition: {
            columns: ["priority", "status"],
            query: "issue_priority:1 OR issue_priority:>=2",
            filter: { issue_priority: { $lt: 5 } },
            orderBy: {
              field: "ISSUE_PRIORITY",
              direction: OrderDirection.DESC,
            },
          },
        };
        const personal = await service.create(input);
        expect((await service.get(personal.id))?.id).toBe(personal.id);
        await expect(
          service.create({ ...input, shared: true }),
        ).rejects.toMatchObject({ status: 403 });
        ability.update([{ action: "manage", subject: "all" }]);
        const saved = await graphql({
          schema: executable,
          contextValue: { req: {} },
          source: `mutation WorkspaceCustomViewCreate($input: WorkspaceCustomViewCreateInput!) { workspaceCustomViewCreate(input: $input) { id ownerId shared ... on CustomView { resourceType definition { filter columns } } } }`,
          variableValues: { input: { ...input, shared: true } },
        });
        expect(saved.errors).toBeUndefined();
        expect(ViewGuard.handlers.has("workspaceCustomViewCreate")).toBe(true);
        const shared = saved.data?.workspaceCustomViewCreate as {
          id: string;
          ownerId: string;
          shared: boolean;
          resourceType: string;
        };
        expect(shared).toMatchObject({
          shared: true,
          resourceType: "ISSUE",
          definition: { columns: ["priority", "status"] },
        });
        expect(shared.id).toMatch(/^[0-9a-f-]{14}7/);
        expect(shared.ownerId).toBe(alice.id);
        expect((await service.list("ISSUE", { first: 10 })).edges).toHaveLength(
          2,
        );
        const bobEm = select(bob);
        viewReads.length = 0;
        const batch = await Promise.all([
          service.get(personal.id, "ISSUE"),
          service.get(shared.id, "ISSUE"),
          service.get(shared.id.toUpperCase(), "ISSUE"),
          service.get(crypto.randomUUID(), "ISSUE"),
          service.get(shared.id),
          service.get(retired.id, "ISSUE"),
          service.get(personal.id.toUpperCase(), "ISSUE"),
        ]);
        expect(batch.map((view) => view?.id ?? null)).toEqual([
          null,
          shared.id,
          shared.id,
          null,
          shared.id,
          null,
          null,
        ]);
        expect(batch[1]).toBe(batch[2]);
        expect(batch[1]).toBe(batch[4]);
        expect(viewReads).toHaveLength(1);
        const apply = (id: string, overrides: Record<string, unknown> = {}) =>
          graphql({
            schema: executable,
            contextValue: { req: {} },
            source: `query Apply($id: ID!, $query: String, $filter: IssueFilter, $order: IssueOrder) {
              issues(customViewId: $id, first: 10, query: $query, filter: $filter, orderBy: $order) { edges { node { priority } } }
              matchingIssues(customViewId: $id, query: $query, filter: $filter) { count }
            }`,
            variableValues: { id, ...overrides },
          });
        const invalidInput = { code: "BAD_USER_INPUT", http: { status: 400 } };
        const mutations = executable.getMutationType()?.getFields();
        expect(
          mutations?.issueCountPreview.args.map((arg) => arg.name).sort(),
        ).toEqual(["filter", "query"]);
        expect(
          mutations?.issueBulkPreview.args.map((arg) => arg.name).sort(),
        ).toEqual(["customViewId", "filter", "query"]);
        const preview = (customViewId?: string) =>
          execute(
            `mutation Preview($customViewId: ID, $filter: IssueFilter!) {
              issueBulkPreview(customViewId: $customViewId, query: "issue_priority:>=2", filter: $filter)
            }`,
            {
              customViewId,
              filter: {
                id: { $in: [1, 2, 5].map((index) => issues[index].id) },
              },
            },
          );
        expect(await preview()).toEqual({ data: { issueBulkPreview: 2 } });
        expect(await preview(shared.id)).toEqual({
          data: { issueBulkPreview: 1 },
        });
        expect((await preview(personal.id)).errors?.[0]?.extensions).toEqual(
          invalidInput,
        );
        const expectedPage = (priorities: number[]) => ({
          data: {
            issues: {
              edges: priorities.map((priority) => ({ node: { priority } })),
            },
            matchingIssues: { count: priorities.length },
          },
        });
        expect(await apply(shared.id)).toEqual(expectedPage([4, 3, 2, 1]));
        expect(inspectGuardArgs.mock.results.at(-1)?.value).toMatchObject({
          query: input.definition.query,
          filter: { priority: { $lt: 5 } },
          orderBy: { field: "priority", direction: OrderDirection.DESC },
        });
        // The request alone fits the depth limit. Intersecting it with the saved OR adds one level.
        let deepQuery = "issue_priority:0";
        for (const operator of ["OR", "AND", "OR", "AND", "OR"]) {
          deepQuery = `(${deepQuery} ${operator} issue_priority:1)`;
        }
        for (const field of [
          "issues(first: 1, query: $query, customViewId: $id) { edges { node { priority } } }",
          "matchingIssues(query: $query, customViewId: $id) { count }",
        ]) {
          const document = `query($query: String!, $id: ID) { ${field} }`;
          expect(
            (await execute(document, { query: deepQuery })).errors,
          ).toBeUndefined();
          const result = await execute(document, {
            query: deepQuery,
            id: shared.id,
          });
          expect(result.errors?.[0]?.extensions).toEqual(invalidInput);
        }
        let deepFilter: Record<string, unknown> = { issue_priority: 2 };
        for (let depth = 0; depth < 5; depth++) {
          deepFilter = { $and: [deepFilter] };
        }
        expect(
          (await apply(shared.id, { filter: deepFilter })).errors?.[0],
        ).toMatchObject({
          message: expect.stringMatching(
            /resulting filter.*connection limits/i,
          ),
          extensions: invalidInput,
        });
        const criteria = {
          query: "issue_priority:>=2 OR issue_priority:0",
          filter: { issue_priority: { $ne: 4 } },
        };
        expect(await apply(shared.id, criteria)).toEqual(expectedPage([3, 2]));
        expect(
          await apply(shared.id, {
            ...criteria,
            order: { field: "ISSUE_PRIORITY", direction: "ASC" },
          }),
        ).toEqual(expectedPage([2, 3]));
        expect(
          await apply(shared.id, { filter: { issue_priority: 5 } }),
        ).toEqual(expectedPage([]));
        expect(
          await apply(shared.id, { query: "  ", filter: null, order: null }),
        ).toEqual(expectedPage([4, 3, 2, 1]));
        for (const id of [personal.id, crypto.randomUUID()]) {
          expect((await apply(id, criteria)).errors?.[0]?.extensions).toEqual(
            invalidInput,
          );
        }
        const nested = (id: string) =>
          graphql({
            schema: executable,
            contextValue: { req: {} },
            source: `query($id: ID!, $filter: IssueFilter!) {
            issues(first: 2) { edges { node {
              children(first: 2, customViewId: $id, filter: $filter) { edges { node { priority } } }
              childrenCount(customViewId: $id, filter: $filter) { count }
            } } }
          }`,
            variableValues: { id, filter: { issue_priority: { $gt: 2 } } },
          });
        viewReads.length = 0;
        expect(await nested(shared.id)).toEqual({
          data: {
            issues: {
              edges: Array.from({ length: 2 }, () => ({
                node: {
                  children: {
                    edges: [4, 3].map((priority) => ({ node: { priority } })),
                  },
                  childrenCount: { count: 2 },
                },
              })),
            },
          },
        });
        expect(viewReads).toHaveLength(1);
        expect((await nested(personal.id)).errors?.[0]?.extensions).toEqual(
          invalidInput,
        );
        const page = await graphql({
          schema: executable,
          contextValue: { req: {} },
          source: `{ workspaceCustomViews(resourceType: ISSUE, first: 1) { edges { node { id resourceType } } } }`,
        });
        expect(page.errors).toBeUndefined();
        expect(page.data?.workspaceCustomViews).toEqual({
          edges: [{ node: { id: shared.id, resourceType: "ISSUE" } }],
        });
        expect(await service.get(personal.id)).toBeNull();
        expect((await service.get(shared.id))?.ownerId).toBe(alice.id);
        expect(
          await bobEm.findOne(WorkspaceCustomView, personal.id),
        ).toBeNull();
        expect(
          await bobEm.nativeUpdate(WorkspaceCustomView, shared.id, {
            name: "Other",
          }),
        ).toBe(0);
        await expect(
          service.update({ id: shared.id, name: "Other" }),
        ).rejects.toMatchObject({ status: 404 });
        // An older view can refer to a sort field that the current connection retired.
        await select(alice).nativeUpdate(WorkspaceCustomView, shared.id, {
          definition: {
            ...input.definition,
            orderBy: { field: "RETIRED", direction: OrderDirection.DESC },
          },
        });
        select(bob);
        expect(
          await apply(shared.id, {
            order: { field: "ISSUE_PRIORITY", direction: "ASC" },
          }),
        ).toEqual(expectedPage([1, 2, 3, 4]));
        const count = await graphql({
          schema: executable,
          contextValue: { req: {} },
          source:
            "query($id: ID!) { matchingIssues(customViewId: $id) { count } }",
          variableValues: { id: shared.id },
        });
        expect(count).toEqual({ data: { matchingIssues: { count: 4 } } });
        expect((await apply(shared.id)).errors?.[0]?.extensions).toEqual(
          invalidInput,
        );
        ability.update([]);
        await expect(service.get(shared.id)).rejects.toMatchObject({
          status: 403,
        });
        expect((await apply(shared.id)).errors?.[0]?.extensions.code).toBe(
          "FORBIDDEN",
        );
        ability.update([{ action: "manage", subject: "all" }]);
        const other = select(outsider);
        expect(await other.findOne(WorkspaceCustomView, shared.id)).toBeNull();
        expect((await service.list("ISSUE", { first: 10 })).edges).toEqual([]);
        // Check the service boundary even when the manager can read every row.
        RequestContext.set(EntityManager, seed.fork());
        expect(await service.get(shared.id)).toBeNull();
        select(alice);
        expect(
          await execute(
            "mutation($input: WorkspaceCustomViewUpdateInput!) { workspaceCustomViewUpdate(input: $input) { name shared } }",
            { input: { id: shared.id, name: "Private", shared: false } },
          ),
        ).toEqual({
          data: {
            workspaceCustomViewUpdate: { name: "Private", shared: false },
          },
        });
        select(bob);
        expect(
          await execute(
            "query($id: ID!) { workspaceCustomView(id: $id) { id } }",
            { id: shared.id },
          ),
        ).toEqual({ data: { workspaceCustomView: null } });
        select(alice);
        expect(
          await execute(
            "mutation($id: ID!) { workspaceCustomViewDelete(id: $id) }",
            { id: shared.id },
          ),
        ).toEqual({ data: { workspaceCustomViewDelete: shared.id } });
        expect(await service.get(shared.id)).toBeNull();
      },
      { type: "test" },
    );
  } finally {
    await app.close();
  }
});
