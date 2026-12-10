import { execFile } from "node:child_process";

it("keeps a request context across REPL commands, then tears down middleware and Nest", async () => {
  const script = `
    import { repl } from "@nest-boot/repl";
    import { RequestContext } from "@nest-boot/request-context";
    import { Module } from "@nestjs/common";
    RequestContext.registerMiddleware("probe", async (ctx, next) => {
      ctx.set("active", true);
      try { return await next(); } finally { console.log("MIDDLEWARE_DONE"); }
    });
    class Root {}
    Module({providers: [{provide: "probe", useValue: {
      context: () => RequestContext.current(),
      onApplicationShutdown() { console.log("NEST_CLOSED"); }
    }}]})(Root);
    await repl(Root);
  `;
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile(
      process.execPath,
      ["--input-type=module", "-e", script],
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr, { cause: error }));
        } else {
          resolve(stdout);
        }
      },
    );
    child.stdin?.end(
      'get("probe").context().set("value", 42)\n[get("probe").context().type, get("probe").context().get("value"), get("probe").context().get("active")]\n.exit\n',
    );
  });
  expect(output).toMatch(/'repl', 42, true/);
  expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
});
