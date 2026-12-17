import { spawn } from "node:child_process";
import { once } from "node:events";

const fixture = `
  import { once } from "node:events";
  import { syncBuiltinESMExports } from "node:module";
  import nodeRepl from "node:repl";
  import { mock } from "node:test";
  import { CommandFactory } from "@nest-boot/command";
  import { ReplModule } from "@nest-boot/repl";
  import { RequestContext, RequestContextMiddlewareManager, RequestContextModule } from "@nest-boot/request-context";
  import { Module } from "@nestjs/common";
  const probe = async (ctx, next) => {
    console.log("MIDDLEWARE_OPEN", ctx.type);
    ctx.set("active", true);
    try { return await next(); } finally { console.log("MIDDLEWARE_DONE"); }
  };
  class Root {}
  Module({imports: [RequestContextModule], providers: [{
    provide: "probe", inject: [RequestContextMiddlewareManager],
    useFactory(manager) {
      manager.use("probe", probe);
      return {
        context: () => RequestContext.current(),
        async onApplicationShutdown(signal) {
          await new Promise(r => setTimeout(r, 15));
          console.log("NEST_CLOSED", signal);
        }
      };
    }
  }]})(Root);

  let running;
  async function open() {
    // Observe Node's terminal in this child without exposing it from the command.
    const start = mock.method(nodeRepl, "start");
    syncBuiltinESMExports();
    const ready = once(process.stdin, "resume");
    running = CommandFactory.run([Root, ReplModule], {args: ["repl"]});
    await ready;
    return start.mock.calls[0].result;
  }
`;

/**
 * Runs one REPL in its own process with stdin kept open until the session ends.
 * @param script - Child code that drives the real session.
 * @returns Process status and combined output after shutdown.
 */
async function run(script: string) {
  const child = spawn(
    process.execPath,
    ["--input-type=module", "-e", fixture + script + "\nawait running;"],
    { timeout: 8000, killSignal: "SIGKILL" },
  );
  let output = "";
  child.stdout.on("data", (chunk: Buffer) => {
    output += chunk.toString();
  });
  child.stderr.on("data", (chunk: Buffer) => {
    output += chunk.toString();
  });
  const [code, signal] = await once(child, "close");
  return { code, signal, output };
}

it("keeps a request context across commands, then closes middleware and Nest", async () => {
  const { code, output } = await run(`
    await open();
    process.stdin.push('get("probe").context().set("value", 42)\\n[get("probe").context().type, get("probe").context().get("value"), get("probe").context().get("active")]\\n.exit\\n');
  `);
  expect(code).toBe(0);
  expect(output).toMatch(/'command', 42, true/);
  expect(output.match(/MIDDLEWARE_OPEN command/g)).toHaveLength(1);
  expect(output.match(/MIDDLEWARE_DONE/g)).toHaveLength(1);
  expect(output.match(/NEST_CLOSED/g)).toHaveLength(1);
  expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
});

it.each(["process.stdin", "server"])(
  "closes the terminal and unwinds Nest when %s emits an error",
  async (emitter) => {
    const { code, output } = await run(`
    const server = await open();
    server.once("exit", () => console.log("TERMINAL_CLOSED"));
    ${emitter}.emit("error", new Error("input read failed"));
  `);
    expect(output).toMatch(
      /TERMINAL_CLOSED[\s\S]*MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/,
    );
    expect(output).toContain("input read failed");
    expect(code).toBe(1);
  },
);

it.skipIf(process.platform === "win32")(
  "closes the command session gracefully on SIGTERM",
  async () => {
    const { code, signal, output } = await run(`
    const server = await open();
    server.once("exit", () => console.log("TERMINAL_CLOSED"));
    process.kill(process.pid, "SIGTERM");
  `);
    expect(signal).toBeNull();
    expect(code).toBe(0);
    expect(output).toMatch(
      /TERMINAL_CLOSED[\s\S]*MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/,
    );
  },
);

it.skipIf(process.platform === "win32")(
  "preserves a host SIGTERM handler",
  async () => {
    const { code, signal, output } = await run(`
    process.once("SIGTERM", () => console.log("HOST_SIGTERM"));
    await open();
    process.kill(process.pid, "SIGTERM");
  `);
    expect(signal).toBeNull();
    expect(code).toBe(0);
    expect(output.match(/HOST_SIGTERM/g)).toHaveLength(1);
    expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
  },
);

it.each([["--help"], ["repl", "--help"]].map((args) => [args]))(
  "shows help for %j without starting a session",
  async (args) => {
    const { code, output } = await run(`
      await CommandFactory.run([Root, ReplModule], {args: ${JSON.stringify(args)}});
    `);
    expect(code, output).toBe(0);
    expect(output).toContain("nb repl");
    expect(output).toContain("interactive Nest REPL");
  },
);

it("restores Nest bindings after a context reset and closes on end of input", async () => {
  const { code, output } = await run(`
    const server = await open();
    const context = {};
    server.emit("reset", context);
    console.log("RESET", typeof context.get);
    console.log("FD", server.input.fd === process.stdin.fd);
    console.log("REF", server.input.ref() === process.stdin);
    process.stdin.push(null);
  `);
  expect(code, output).toBe(0);
  expect(output).toContain("RESET function");
  expect(output).toContain("FD true");
  expect(output).toContain("REF true");
  expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
});

it("closes the terminal and Nest if connecting stdin fails during startup", async () => {
  const { code, output } = await run(`
    process.stdin.on("newListener", (event) => {
      if (event === "data") throw new Error("cannot attach stdin");
    });
    await CommandFactory.run([Root, ReplModule], {args:["repl"]});
  `);
  expect(code).toBe(1);
  expect(output).toContain("cannot attach stdin");
  expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
});

it.each(["signal", "stdin"])(
  "unwinds a pending top-level await after %s shutdown",
  async (reason) => {
    if (reason === "signal" && process.platform === "win32") {
      return;
    }
    const action =
      reason === "signal"
        ? 'process.kill(process.pid, "SIGTERM")'
        : 'process.stdin.emit("error", new Error("input error"))';
    const { code, signal, output } = await run(`
    await open();
    process.stdin.push(${JSON.stringify('await new Promise(() => { console.log("EVAL_PENDING"); setImmediate(() => ' + action + "); })\n")});
  `);
    expect(output).toMatch(
      /EVAL_PENDING[\s\S]*MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/,
    );
    if (reason === "signal") {
      expect(output).toContain("NEST_CLOSED SIGTERM");
      expect(signal).toBeNull();
      expect(code).toBe(0);
    } else {
      expect(code).toBe(1);
    }
  },
);

it("handles another input error raised while restoring the terminal", async () => {
  const { code, output } = await run(`
    const server = await open();
    const close = server.close.bind(server);
    let attempts = 0;
    server.close = () => {
      if (++attempts === 1) process.stdin.emit("error", new Error("raw mode restore failed"));
      close();
    };
    server.once("close", () => console.log("CLOSE_ATTEMPTS", attempts));
    process.stdin.emit("error", new Error("first read error"));
  `);
  expect(code).toBe(1);
  expect(output).toContain("CLOSE_ATTEMPTS 1");
  expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
});

it.skipIf(process.platform === "win32")(
  "leaves the host running after closing Nest on SIGTERM",
  async () => {
    const { code, signal, output } = await run(`
    await open();
    process.prependOnceListener("SIGTERM", () => {
      setTimeout(() => console.log("HOST_FINISHED"), 100);
    });
    process.kill(process.pid, "SIGTERM");
  `);
    expect(output).toMatch(/NEST_CLOSED SIGTERM[\s\S]*HOST_FINISHED/);
    expect(signal).toBeNull();
    expect(code).toBe(0);
  },
);

it.skipIf(process.platform === "win32")(
  "honors SIGTERM after readline closed during an unfinished evaluation",
  async () => {
    const { code, signal, output } = await run(`
    const server = await open();
    server.once("close", () => process.kill(process.pid, "SIGTERM"));
    server.context.closeTerminal = () => server.close();
    process.stdin.push("await new Promise(() => setImmediate(closeTerminal))\\n");
  `);
    expect(signal).toBeNull();
    expect(code).toBe(0);
    expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED SIGTERM/);
  },
);

it("evaluates an unterminated last line in the session context", async () => {
  const { code, output } = await run(`
    await open();
    process.stdin.push('console.log("FINAL", get("probe").context().type)');
    setImmediate(() => process.stdin.push(null));
  `);
  expect(code).toBe(0);
  expect(output).toContain("FINAL command");
});

it("unwinds Nest when the source closes before EOF", async () => {
  const { output } = await run(`
    await open();
    process.stdin.destroy();
  `);
  expect(output).toMatch(/MIDDLEWARE_DONE[\s\S]*NEST_CLOSED/);
});

it("discards queued terminal commands on forced shutdown", async () => {
  const { code, output } = await run(`
    Object.defineProperty(process.stdout, "isTTY", { value: true });
    await open();
    process.stdin.push('await new Promise(r => { setTimeout(r, 150); setImmediate(() => process.stdin.emit("error", new Error("read failed"))) })\\rconsole.log("QUEUED", "EXECUTED")\\r');
  `);
  expect(code).toBe(1);
  expect(output).toContain("NEST_CLOSED");
  expect(output).not.toContain("QUEUED EXECUTED");
});

it.skipIf(process.platform === "win32")(
  "interrupts a pending evaluation before closing readline with Tab queued",
  async () => {
    const { code, output } = await run(`
      process.env.TERM = "xterm";
      Object.defineProperty(process.stdout, "isTTY", { value: true });
      await open();
      process.stdin.push('await new Promise(r => setTimeout(r, 150))\\r');
      process.stdin.push('Math.ra');
      process.stdin.push('\\t');
      setImmediate(() => process.kill(process.pid, "SIGTERM"));
    `);
    expect(output).toContain("NEST_CLOSED SIGTERM");
    expect(output).not.toContain("ERR_USE_AFTER_CLOSE");
    expect(code).toBe(0);
  },
);
