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
  });

  let terminalClosed = false;
  let closing = false;
  let finish!: () => void;
  const ended = new Promise<void>((resolve) => {
    finish = resolve;
  });
  server.once("exit", finish);
  const onClose = () => {
    terminalClosed = true;
    // Node delays REPL exit while an evaluation is pending. On forced shutdown,
    // readline's close event is sufficient: the terminal has been restored.
    if (closing) {
      finish();
    }
  };
  server.once("close", onClose);
  const close = () => {
    if (closing) {
      return;
    }
    closing = true;
    // Node may replay buffered keys when a pending top-level await settles.
    server.removeAllListeners("line");
    if (terminalClosed) {
      finish();
      return;
    }
    // A failing TTY can synchronously emit another error from setRawMode(false).
    queueMicrotask(() => {
      if (!terminalClosed) {
        server.close();
      }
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
    if (failure) {
      throw failure;
    }
  } finally {
    // Wait for readline to restore terminal mode, including on setup failure.
    if (!terminalClosed) {
      close();
      await ended;
    }
    server.off("exit", finish);
    server.off("close", onClose);
    signal.removeEventListener("abort", close);
    stopWatchingInput();
    server.off("error", onError);
    process.stdin.unpipe(input);
    input.destroy();
  }
}
