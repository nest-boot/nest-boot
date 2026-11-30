import { resolveQueueApiOptions } from "./resolve-queue-api-options.util.js";

describe("resolveQueueApiOptions", () => {
  it("applies default decorators value", () => {
    expect(resolveQueueApiOptions()).toEqual({
      decorators: [],
    });
  });

  it("preserves explicit decorator functions", () => {
    const decorator: ClassDecorator = () => undefined;
    expect(resolveQueueApiOptions({ decorators: [decorator] })).toEqual({
      decorators: [decorator],
    });
  });

  it("rejects non-object options and invalid decorator arrays", () => {
    expect(() => resolveQueueApiOptions(false as unknown as never)).toThrow(
      "Queue API options must be an object",
    );

    expect(() => resolveQueueApiOptions([] as unknown as never)).toThrow(
      "Queue API options must be an object",
    );

    expect(() =>
      resolveQueueApiOptions({
        decorators: [null as unknown as ClassDecorator],
      }),
    ).toThrow("Queue API decorators must be an array of class decorators");
  });
});
