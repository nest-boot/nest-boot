import { resolveFileGraphQLOptions } from "./resolve-file-graphql-options.util.js";

describe("resolveFileGraphQLOptions", () => {
  it("applies default decorators value", () => {
    expect(resolveFileGraphQLOptions()).toEqual({
      decorators: [],
    });
  });

  it("preserves explicit decorator functions", () => {
    const decorator: ClassDecorator = () => undefined;
    expect(resolveFileGraphQLOptions({ decorators: [decorator] })).toEqual({
      decorators: [decorator],
    });
  });

  it("rejects non-object options and invalid decorator arrays", () => {
    expect(() => resolveFileGraphQLOptions(false as unknown as never)).toThrow(
      "Storage GraphQL options must be an object",
    );

    expect(() => resolveFileGraphQLOptions([] as unknown as never)).toThrow(
      "Storage GraphQL options must be an object",
    );

    expect(() =>
      resolveFileGraphQLOptions({
        decorators: ["bad" as unknown as ClassDecorator],
      }),
    ).toThrow(
      "Storage GraphQL decorators must be an array of class decorators",
    );
  });
});
