import { GqlArgumentsHost, GqlExecutionContext } from "@nest-boot/graphql";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host.js";
import { GraphQLInterfaceType } from "graphql";

const root = { id: 1 };
const args = { name: "test" };
const context = { tenant: "public" };
const info = { fieldName: "article" };

describe.each([GqlArgumentsHost, GqlExecutionContext])("$name", (Host) => {
  it("exposes field arguments in GraphQL order", () => {
    const host = new ExecutionContextHost([root, args, context, info]);
    host.setType("graphql");
    const gql = Host.create(host);
    expect(gql.getType()).toBe("graphql");
    expect(gql.getRoot()).toBe(root);
    expect(gql.getArgs()).toBe(args);
    expect(gql.getContext()).toBe(context);
    expect(gql.getInfo()).toBe(info);
  });

  it("aligns resolveType calls with no args parameter", () => {
    const type = new GraphQLInterfaceType({ name: "Resource", fields: {} });
    const host = new ExecutionContextHost([root, context, info, type]);
    host.setType("graphql");
    const gql = Host.create(host);
    expect(gql.getRoot()).toBe(root);
    expect(gql.getArgs()).toBeUndefined();
    expect(gql.getContext()).toBe(context);
    expect(gql.getInfo()).toBe(info);
  });
});
