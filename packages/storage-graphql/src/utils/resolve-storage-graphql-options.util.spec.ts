import { resolveStorageGraphQLOptions } from "./resolve-storage-graphql-options.util.js";

describe("resolveStorageGraphQLOptions", () => {
  it("applies default decorators value", () => {
    expect(resolveStorageGraphQLOptions()).toEqual({
      decorators: [],
    });
  });

  it("preserves explicit decorator functions", () => {
    const decorator: ClassDecorator = () => undefined;
    expect(resolveStorageGraphQLOptions({ decorators: [decorator] })).toEqual({
      decorators: [decorator],
    });
  });

  it("rejects non-object options and invalid decorator arrays", () => {
    expect(() =>
      resolveStorageGraphQLOptions(false as unknown as never),
    ).toThrow("Storage GraphQL options must be an object");

    expect(() => resolveStorageGraphQLOptions([] as unknown as never)).toThrow(
      "Storage GraphQL options must be an object",
    );

    expect(() =>
      resolveStorageGraphQLOptions({
        decorators: ["bad" as unknown as ClassDecorator],
      }),
    ).toThrow(
      "Storage GraphQL decorators must be an array of class decorators",
    );
  });
});
