import { loadJsRedisServerCore } from "./load-js-redis-server-core.util.js";

describe("loadJsRedisServerCore", () => {
  it("loads js-redis-server/core by default", async () => {
    const core = await loadJsRedisServerCore();
    expect(core.RedisServerState).toEqual(expect.any(Function));
  });

  it("wraps missing js-redis-server ERR_MODULE_NOT_FOUND with an actionable install message", async () => {
    const cause = Object.assign(
      new Error("Cannot find package 'js-redis-server'"),
      { code: "ERR_MODULE_NOT_FOUND" },
    );

    await expect(
      loadJsRedisServerCore(() => Promise.reject(cause)),
    ).rejects.toThrow(
      expect.objectContaining({
        message:
          'In-memory Redis requires the optional "js-redis-server" peer dependency. Install it with: pnpm add -D js-redis-server',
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
      loadJsRedisServerCore(() =>
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        Promise.reject(rejection),
      ),
    ).rejects.toBe(rejection);
  });
});
