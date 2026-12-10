import { AsyncLocalStorage } from "node:async_hooks";
import { type REPLServer, start } from "node:repl";
import { finished, Transform } from "node:stream";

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
    breakEvalOnSigint: true,
  });

  let closing = false;
  const ended = new Promise<void>((resolve) => server.once("exit", resolve));
  const close = () => {
    if (closing) {
      return;
    }
    closing = true;
    // Let Node finish interrupting the evaluation and replaying keys before closing
    // readline. Queued commands must not start another evaluation during shutdown.
    server.removeAllListeners("line");
    server.emit("SIGINT");
    setImmediate(() => {
      server.close();
    });
  };
  let failure: Error | undefined;
  const onError = (error: Error) => {
    failure ??= error;
    close();
  };
  const stopWatchingInput = finished(
    process.stdin,
    { readable: true, writable: false },
    (error) => {
      if (error) {
        onError(error);
      } else {
        // Readline dispatches a final unterminated line at EOF.
        runInContext(() => input.end());
      }
    },
  );
  server.on("error", onError);
  signal.addEventListener("abort", close, { once: true });
  try {
    assignToObject(server.context, globalScope);
    server.on("reset", (context: object) =>
      assignToObject(context, globalScope),
    );
    defineDefaultCommandsOnRepl(server);
    process.stdin.pipe(input, { end: false });
    publish(server);
    await ended;
  } catch (error) {
    close();
    await ended;
    throw error;
  } finally {
    signal.removeEventListener("abort", close);
    stopWatchingInput();
    server.off("error", onError);
    process.stdin.unpipe(input);
    input.destroy();
  }
  if (failure) {
    throw failure;
  }
}
