import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { createServer } from "vite";

import { nestBoot } from "../../src/index.js";
import { createViteProject } from "../fixtures/vite-project.fixture.js";

const createGraphQLProject = async () => {
  const { root, directory } = await createViteProject();
  const writePage = (page: string) =>
    writeFile(
      join(directory, "server.ts"),
      `export default { fetch: () => new Response("${page}") };`,
    );
  const writeModel = (field: string, status: string) =>
    writeFile(
      join(root, "model.ts"),
      `
      import { Field, ObjectType } from "@nest-boot/graphql";
      import { Status } from "./state.js";
      export const statuses = { ${status}: { value: "current", description: "Current status." } };

      @ObjectType({ description: "A widget." })
      export class Widget {
        @Field(() => String, { description: "Display name." })
        ${field} = "sample";

        @Field(() => Status, { description: "Widget status." })
        status = "current";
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
    import { createDynamicEnumType } from "@nest-boot/graphql";
    export const Status = createDynamicEnumType({
      name: "Status", description: "Widget status."
    });
    export const events: string[] = [];
  `,
  );
  await writeFile(
    join(root, "main.ts"),
    `
    import { Module, SetMetadata } from "@nestjs/common";
    import { NestFactory } from "@nestjs/core";
    import { DynamicEnumRegistry, GraphQLModule, createDynamicResolver } from "@nest-boot/graphql";
    import { WidgetResolver } from "./resolver.js";
    import { statuses } from "./model.js";
    import { events, Status } from "./state.js";

    @Module({
      imports: [GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false })],
      providers: [createDynamicResolver(WidgetResolver, [SetMetadata("fixture", true)])],
    })
    class AppModule {
      onModuleInit() { events.push("init"); }
      onModuleDestroy() { events.push("destroy"); }
    }

    export async function createApp() {
      const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
      app.get(DynamicEnumRegistry).register(Status, statuses);
      return app;
    }
  `,
  );
  await writeModel("title", "DRAFT");
  await writeResolver("widget", "label");
  await writePage("before");

  return { root, writeResolver, writeModel, writePage };
};

it("rebuilds the live GraphQL schema when Vite reloads a resolver or model", async () => {
  const { root, writeResolver, writeModel, writePage } =
    await createGraphQLProject();
  const server = await createServer({
    root,
    configFile: false,
    plugins: nestBoot({ entry: "main.ts" }),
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

    const original = "{ widget { title label status } }";
    const first = {
      data: { widget: { title: "sample", label: "label", status: "DRAFT" } },
    };
    expect(await query(original)).toEqual(first);

    const page = async () => await (await fetch(url)).text();
    expect(await page()).toBe("before");
    await writePage("after");
    await expect.poll(page, reload).toBe("after");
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

    await writeModel("name", "READY");
    await expect
      .poll(() => query("{ item { name caption status } }"), reload)
      .toEqual({
        data: { item: { name: "sample", caption: "caption", status: "READY" } },
      });
    await expectMissing(renamed, "title");
    expect(
      await query('{ __type(name: "Status") { enumValues { name } } }'),
    ).toEqual({
      data: { __type: { enumValues: [{ name: "READY" }] } },
    });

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
  } finally {
    await server.close();
  }
});
