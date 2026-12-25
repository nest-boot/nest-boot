import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { createServer } from "vite";

import { nestBoot } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

const createGraphQLProject = async () => {
  const root = await createViteProject();
  const writePriority = (member: string, description: string) =>
    writeFile(
      join(root, "priority.enum.ts"),
      `
      import { describeEnumType } from "@nest-boot/graphql";
      export enum Priority { ${member} = "${member}" }
      describeEnumType(Priority, {
        name: "Priority",
        description: "Widget priority.",
        valuesMap: { ${member}: { description: "${description}" } },
      });
    `,
    );
  const writeStatus = (description: string) =>
    writeFile(
      join(root, "status.enum.ts"),
      `
      import { createDynamicEnumType } from "@nest-boot/graphql";
      export const Status = createDynamicEnumType({
        name: "Status",
        description: "${description}",
      });
    `,
    );
  const writeModel = (field: string, status: string, archive = true) =>
    writeFile(
      join(root, "model.ts"),
      `
      import { Field, ObjectType } from "@nest-boot/graphql";
      import { Priority } from "./priority.enum.js";
      import { Status } from "./status.enum.js";
      export const archiveEnabled = ${String(archive)};
      export const statuses = { ${status}: { value: "current", description: "Current status." } };

      @ObjectType({ description: "A widget." })
      export class Widget {
        @Field(() => String, { description: "Display name." })
        ${field} = "sample";

        @Field(() => Status, { description: "Widget status." })
        status = "current";

        @Field(() => Priority, { description: "Widget priority." })
        priority = Object.values(Priority)[0];
      }
    `,
    );
  const writeResolver = (query: string, field?: string) =>
    writeFile(
      join(root, "resolver.ts"),
      `
      import { Query, ResolveField, Resolver } from "@nest-boot/graphql";
      import { Widget } from "./model.js";

      @Resolver(() => Widget)
      export class WidgetResolver {
        @Query(() => Widget, { description: "Get a widget." })
        ${query}() { return new Widget(); }

        ${
          field
            ? `@ResolveField(() => String, { description: "Widget label." })
        ${field}() { return "${field}"; }`
            : ""
        }
      }
    `,
    );
  await writeFile(
    join(root, "state.ts"),
    `
    export const events: string[] = [];
  `,
  );
  await writeFile(
    join(root, "main.ts"),
    `
    import { Module, SetMetadata } from "@nestjs/common";
    import { NestFactory } from "@nestjs/core";
    import { GraphQLModule, createDynamicResolver } from "@nest-boot/graphql";
    import { WidgetResolver } from "./resolver.js";
    import { archiveEnabled, statuses } from "./model.js";
    import { Priority } from "./priority.enum.js";
    import { events } from "./state.js";
    import { Status } from "./status.enum.js";

    @Module({
      imports: [
        GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ...(archiveEnabled ? [
          GraphQLModule.forFeature({ enums: [{ type: Status, values: { ARCHIVED: {} } }] }),
        ] : []),
        GraphQLModule.forFeature({ enums: [Priority, { type: Status, values: statuses }] }),
      ],
      providers: [createDynamicResolver(WidgetResolver, [SetMetadata("fixture", true)])],
    })
    class AppModule {
      onModuleInit() { events.push("init"); }
      onModuleDestroy() { events.push("destroy"); }
    }

    export async function createApp() {
      return NestFactory.create(AppModule, { logger: false, abortOnError: false });
    }
  `,
  );
  await writePriority("LOW", "Low priority.");
  await writeStatus("Widget status.");
  await writeModel("title", "DRAFT");
  await writeResolver("widget", "label");

  return { root, writeResolver, writeModel, writePriority, writeStatus };
};

it("rebuilds the live GraphQL schema when Vite reloads a resolver, model or enum", async () => {
  const { root, writeResolver, writeModel, writePriority, writeStatus } =
    await createGraphQLProject();
  const server = await createServer({
    root,
    configFile: false,
    plugins: [nestBoot({ entry: "main.ts" })],
    ssr: { external: true },
    server: {
      host: "127.0.0.1",
      port: 0,
      // Rapid edits to the same file can otherwise be coalesced into one event.
      watch: { awaitWriteFinish: { stabilityThreshold: 75, pollInterval: 10 } },
    },
    optimizeDeps: { noDiscovery: true },
    logLevel: "error",
  });
  try {
    await server.listen();
    const url = server.resolvedUrls?.local[0];
    assert(url);
    const { events } = await server.ssrLoadModule("/state.ts");
    const reload = { timeout: 5000 };
    const query = async (source: string) => {
      const response = await fetch(url + "graphql", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: source }),
      });
      if (response.status >= 500) {
        throw new Error(await response.text());
      }
      return await response.json();
    };
    const expectMissing = async (source: string, field: string) => {
      expect(await query(source)).toMatchObject({
        errors: [
          {
            message: expect.stringContaining(`Cannot query field "${field}"`),
            extensions: { code: "GRAPHQL_VALIDATION_FAILED" },
          },
        ],
      });
    };

    const expectStatuses = async (...names: string[]) => {
      expect(
        await query('{ __type(name: "Status") { enumValues { name } } }'),
      ).toEqual({
        data: { __type: { enumValues: names.map((name) => ({ name })) } },
      });
    };

    const original = "{ widget { title label status } }";
    const first = {
      data: { widget: { title: "sample", label: "label", status: "DRAFT" } },
    };
    expect(await query(original)).toEqual(first);
    await expectStatuses("ARCHIVED", "DRAFT");

    const loadPriority = async () =>
      (await server.ssrLoadModule("/priority.enum.ts")).Priority;
    const originalPriority = await loadPriority();
    expect(events).toEqual(["init"]);

    await writeResolver("item", "caption");
    const renamed = "{ item { title caption status } }";
    const second = {
      data: { item: { title: "sample", caption: "caption", status: "DRAFT" } },
    };
    await expect
      .poll(() => Promise.all([query(renamed), query(renamed)]), reload)
      .toEqual([second, second]);
    expect(events).toEqual(["init", "destroy", "init"]);
    await expectMissing(original, "widget");
    await expectMissing("{ item { label } }", "label");

    await writeModel("name", "READY", false);
    await expect
      .poll(() => query("{ item { name caption status } }"), reload)
      .toEqual({
        data: { item: { name: "sample", caption: "caption", status: "READY" } },
      });
    await expectMissing(renamed, "title");
    await expectStatuses("READY");

    await writeResolver("item");
    await vi.waitFor(
      () => expectMissing("{ item { caption } }", "caption"),
      reload,
    );
    expect(await query("{ item { name status } }")).toEqual({
      data: { item: { name: "sample", status: "READY" } },
    });

    await writeModel("title", "DRAFT");
    await expect
      .poll(() => query("{ item { title status } }"), reload)
      .toEqual({
        data: { item: { title: "sample", status: "DRAFT" } },
      });
    await writeResolver("widget", "label");
    await expect.poll(() => query(original), reload).toEqual(first);
    await expectMissing(renamed, "item");
    await expectStatuses("ARCHIVED", "DRAFT");

    const status = () =>
      query('{ widget { status } __type(name: "Status") { description } }');
    const expectedStatus = (description: string) => ({
      data: { widget: { status: "DRAFT" }, __type: { description } },
    });
    expect(await status()).toEqual(expectedStatus("Widget status."));
    await writeStatus("Updated widget status.");
    await expect
      .poll(status, reload)
      .toEqual(expectedStatus("Updated widget status."));
    await expectStatuses("ARCHIVED", "DRAFT");

    expect(await loadPriority()).toBe(originalPriority);
    const priority = () =>
      query(
        '{ widget { priority } __type(name: "Priority") { enumValues { name description } } }',
      );
    const expected = (name: string, description: string) => ({
      data: {
        widget: { priority: name },
        __type: { enumValues: [{ name, description }] },
      },
    });
    expect(await priority()).toEqual(expected("LOW", "Low priority."));
    await writePriority("LOW", "Can wait.");
    await expect.poll(priority, reload).toEqual(expected("LOW", "Can wait."));
    expect(await loadPriority()).not.toBe(originalPriority);
    await writePriority("HIGH", "Urgent.");
    await expect.poll(priority, reload).toEqual(expected("HIGH", "Urgent."));
    await writePriority("LOW", "Low priority.");
    await expect
      .poll(priority, reload)
      .toEqual(expected("LOW", "Low priority."));
  } finally {
    await server.close();
  }
});
