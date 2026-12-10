import { AsyncLocalStorage } from "node:async_hooks";
import { type REPLServer, start } from "node:repl";
import { Transform } from "node:stream";

import { clc } from "@nestjs/common/utils/cli-colors.util";
import { assignToObject } from "@nestjs/core/repl/assign-to-object.util";
import { defineDefaultCommandsOnRepl } from "@nestjs/core/repl/repl-native-commands";

/**
 * Keeps terminal input in the active request context and waits for readline to close.
 * @param globalScope - Native Nest REPL bindings.
 * @param signal - Aborted when the host receives SIGTERM.
 * @param publish - Exposes the initialized REPL to the caller.
 */
export async function runReplSession(
  globalScope: object,
  signal: AbortSignal,
  publish: (server: REPLServer) => void,
): Promise<void> {
  signal.throwIfAborted();
  const runInContext = AsyncLocalStorage.snapshot();
  const input = new Transform({
    transform(chunk, _encoding, callback) {
      runInContext(callback, null, chunk);
    },
  });
  const server = start({
    input: new Proxy(input, {
      get(target, key, receiver) {
        if (key in target) {
          return Reflect.get(target, key, receiver);
        }
        const value: unknown = Reflect.get(process.stdin, key);
        return typeof value === "function" ? value.bind(process.stdin) : value;
      },
    }),
    output: process.stdout,
    prompt: clc.green("> "),
    ignoreUndefined: true,
  });

  let terminalClosed = false;
  const exited = new Promise<void>((resolve) =>
    server.once("exit", () => {
      terminalClosed = true;
      resolve();
    }),
  );
  const close = () => {
    server.close();
  };
  let failure: Error | undefined;
  const onError = (error: Error) => {
    failure ??= error;
    close();
  };
  process.stdin.on("error", onError);
  server.on("error", onError);
  signal.addEventListener("abort", close, { once: true });
  try {
    assignToObject(server.context, globalScope);
    server.on("reset", (context: object) =>
      assignToObject(context, globalScope),
    );
    defineDefaultCommandsOnRepl(server);
    process.stdin.pipe(input);
    publish(server);
    await exited;
    if (failure) {
      throw failure;
    }
  } finally {
    // Wait for readline to restore terminal mode, including on setup failure.
    if (!terminalClosed) {
      close();
      await exited;
    }
    signal.removeEventListener("abort", close);
    process.stdin.off("error", onError);
    server.off("error", onError);
    process.stdin.unpipe(input);
    input.destroy();
  }
}
