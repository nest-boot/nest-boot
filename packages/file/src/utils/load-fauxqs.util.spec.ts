import { loadFauxqs } from "./load-fauxqs.util.js";

describe("loadFauxqs", () => {
  it("loads fauxqs by default", async () => {
    const mod = await loadFauxqs();
    expect(mod.startFauxqs).toEqual(expect.any(Function));
  });

  it("wraps missing fauxqs ERR_MODULE_NOT_FOUND with an actionable install message", async () => {
    const cause = Object.assign(new Error("Cannot find package 'fauxqs'"), {
      code: "ERR_MODULE_NOT_FOUND",
    });

    await expect(loadFauxqs(() => Promise.reject(cause))).rejects.toThrow(
      expect.objectContaining({
        message:
          'Testing S3 storage requires the optional "fauxqs" peer dependency. Install it with: pnpm add -D fauxqs',
        cause,
      }),
    );
  });

  it.each([
    {
      label: "ERR_MODULE_NOT_FOUND for an unrelated package",
      rejection: Object.assign(new Error("Cannot find package 'other-pkg'"), {
        code: "ERR_MODULE_NOT_FOUND",
      }),
    },
    {
      label: "an Error with a non-module-not-found code",
      rejection: Object.assign(new Error("Permission denied"), {
        code: "EACCES",
      }),
    },
    {
      label: "a plain Error without a code property",
      rejection: new Error("Unexpected loader error"),
    },
    {
      label: "a non-Error rejection value",
      rejection: "raw-loader-failure",
    },
  ])("rethrows $label unchanged", async ({ rejection }) => {
    await expect(
      loadFauxqs(() =>
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        Promise.reject(rejection),
      ),
    ).rejects.toBe(rejection);
  });
});
