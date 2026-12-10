import { resolveUploadResolverOptions } from "./resolve-upload-resolver-options.util.js";

describe("resolveUploadResolverOptions", () => {
  it("applies default decorators value and honors false", () => {
    expect(resolveUploadResolverOptions()).toEqual({
      decorators: [],
    });
    expect(resolveUploadResolverOptions(false)).toBeNull();
  });

  it("preserves explicit decorator functions", () => {
    const decorator: ClassDecorator = () => undefined;
    expect(resolveUploadResolverOptions({ decorators: [decorator] })).toEqual({
      decorators: [decorator],
    });
  });

  it("rejects non-object options and invalid decorator arrays", () => {
    expect(() =>
      resolveUploadResolverOptions(true as unknown as never),
    ).toThrow("File upload options must be an object");

    expect(() => resolveUploadResolverOptions([] as unknown as never)).toThrow(
      "File upload options must be an object",
    );

    expect(() =>
      resolveUploadResolverOptions({
        decorators: ["bad" as unknown as ClassDecorator],
      }),
    ).toThrow("File upload decorators must be an array of class decorators");
  });
});
