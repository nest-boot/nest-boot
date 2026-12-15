import { AsyncLocalStorage } from "node:async_hooks";
import { start } from "node:repl";
import { finished, Transform } from "node:stream";

import { BaseCommand, Command } from "@nest-boot/command";
import { clc } from "@nestjs/common/utils/cli-colors.util";
import { assignToObject } from "@nestjs/core/repl/assign-to-object.util";
import { ReplContext } from "@nestjs/core/repl/repl-context";
import { defineDefaultCommandsOnRepl } from "@nestjs/core/repl/repl-native-commands";

/** Keeps the CLI application and its request context alive until the REPL exits. */
@Command({
  paths: [["repl"]],
  usage: { description: "Open an interactive Nest REPL." },
})
export class ReplCommand extends BaseCommand {
  /** Opens the terminal against the command's existing application. */
  async execute(): Promise<void> {
    const { host, stdin, stdout } = this.context;
    const { globalScope } = new ReplContext(host.app);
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
          const value: unknown = Reflect.get(stdin, key);
          return typeof value === "function" ? value.bind(stdin) : value;
        },
      }),
      output: stdout,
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
      stdin,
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
    const onSigterm = () => {
      host.shutdownSignal = "SIGTERM";
      close();
    };
    process.on("SIGTERM", onSigterm);
    try {
      assignToObject(server.context, globalScope);
      server.on("reset", (context: object) =>
        assignToObject(context, globalScope),
      );
      defineDefaultCommandsOnRepl(server);
      stdin.pipe(input, { end: false });
      await ended;
    } catch (error) {
      close();
      await ended;
      throw error;
    } finally {
      process.off("SIGTERM", onSigterm);
      stopWatchingInput();
      server.off("error", onError);
      stdin.unpipe(input);
      input.destroy();
    }
    if (failure) {
      throw failure;
    }
  }
}
