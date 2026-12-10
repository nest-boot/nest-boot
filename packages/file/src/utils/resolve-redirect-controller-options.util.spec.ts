import { resolveRedirectControllerOptions } from "./resolve-redirect-controller-options.util.js";

describe("resolveRedirectControllerOptions", () => {
  it("applies default path and @Public() decorator", () => {
    const resolved = resolveRedirectControllerOptions();
    expect(resolved).not.toBeNull();
    expect(resolved?.path).toBe("files");
    expect(resolved?.decorators).toHaveLength(1);
    expect(resolved?.decorators[0]).toBeTypeOf("function");
  });

  it("honors disabled redirect and custom path or decorators", () => {
    expect(resolveRedirectControllerOptions(false)).toBeNull();

    const decorator: ClassDecorator = () => undefined;
    expect(
      resolveRedirectControllerOptions({
        path: "/media/download/",
        decorators: [decorator],
      }),
    ).toEqual({
      path: "media/download",
      decorators: [decorator],
    });
  });

  it("rejects non-object options and dynamic route segments", () => {
    for (const invalid of [null, []] as const) {
      expect(() => {
        resolveRedirectControllerOptions(invalid as unknown as never);
      }).toThrow("File redirect options must be an object");
    }

    expect(() => {
      resolveRedirectControllerOptions({ path: "/files/:id" });
    }).toThrow("File redirect path must contain only static URL segments");
  });
});
